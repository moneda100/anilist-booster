use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, AtomicU16},
        Mutex, OnceLock,
    },
    time::{SystemTime, UNIX_EPOCH},
};

use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use tauri::AppHandle;

pub const KEYRING_SERVICE: &str = "com.anilistbooster.desktop";
pub const KEYRING_USER: &str = "anilist_token";

#[derive(Debug, Clone)]
pub struct ActiveLaunch {
    pub anilist_id: i64,
    pub imdb_id: String,
    pub stremio_type: String,
    pub baseline_stremio_ep: i64,
    pub baseline_anilist_ep: i64,
    pub expires_at: i64,
    pub title: String,
}

pub struct AppState {
    pub db: Mutex<Connection>,
    pub http: reqwest::Client,
    pub token: Mutex<Option<String>>,
    pub data_dir: PathBuf,
    pub rate: tokio::sync::Mutex<tokio::time::Instant>,
    pub viewer_id: Mutex<Option<i64>>,
    pub addon_port: AtomicU16,
    pub addon_running: AtomicBool,
    pub active_launch: Mutex<Option<ActiveLaunch>>,
    /// (timestamp of last fetch, watching entries)
    pub watching_cache: Mutex<(i64, Vec<Value>)>,
    pub app: OnceLock<AppHandle>,
}

pub fn now_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

pub fn default_settings() -> Value {
    json!({
        "theme": "nocturno",
        "glass_enabled": true,
        "glass_blur": 22,
        "background_art": true,
        "animations": true,
        "client_id": "",
        "notifications_enabled": true,
        "notify_before_minutes": 30,
        "close_to_tray": true,
        "synopsis_auto_translate": true,
        "stremio_auto_update": true,
        "stremio_threshold": 85,
        "stremio_mark_completed": true,
        "stremio_mark_watching": true,
        "manga_minutes_per_chapter": 5,
        "stremio_sync_to_anilist": true
    })
}

pub fn init_state(data_dir: PathBuf) -> Result<AppState, String> {
    fs::create_dir_all(&data_dir).map_err(|e| format!("No se pudo crear la carpeta de datos: {e}"))?;
    let db_path = data_dir.join("anilist_booster.db");
    let conn = Connection::open(&db_path).map_err(|e| format!("No se pudo abrir la base de datos: {e}"))?;
    conn.execute_batch(
        r#"
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        CREATE TABLE IF NOT EXISTS cache (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS translations (
            media_id INTEGER PRIMARY KEY,
            source_hash TEXT NOT NULL,
            text TEXT NOT NULL,
            provider TEXT NOT NULL,
            updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS mapping (
            anilist_id INTEGER PRIMARY KEY,
            imdb_id TEXT NOT NULL,
            tmdb_id TEXT,
            stremio_type TEXT NOT NULL,
            title TEXT
        );
        CREATE TABLE IF NOT EXISTS mapping_imdb (
            imdb_id TEXT NOT NULL,
            anilist_id INTEGER NOT NULL,
            PRIMARY KEY (imdb_id, anilist_id)
        );
        CREATE TABLE IF NOT EXISTS stremio_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            created_at INTEGER NOT NULL,
            action TEXT,
            imdb_id TEXT,
            video_id TEXT,
            anilist_id INTEGER,
            title TEXT,
            episode INTEGER,
            progress REAL,
            current_time REAL,
            duration REAL,
            result TEXT
        );
        CREATE TABLE IF NOT EXISTS stremio_synced (
            anilist_id INTEGER NOT NULL,
            episode INTEGER NOT NULL,
            synced_at INTEGER NOT NULL,
            PRIMARY KEY (anilist_id, episode)
        );
        CREATE TABLE IF NOT EXISTS notified (
            anilist_id INTEGER NOT NULL,
            episode INTEGER NOT NULL,
            kind TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            PRIMARY KEY (anilist_id, episode, kind)
        );
        "#,
    )
    .map_err(|e| format!("No se pudo inicializar la base de datos: {e}"))?;

    let http = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(25))
        .user_agent("AniListBooster/2.0 (Windows Desktop)")
        .build()
        .map_err(|e| format!("No se pudo crear el cliente HTTP: {e}"))?;

    let state = AppState {
        db: Mutex::new(conn),
        http,
        token: Mutex::new(None),
        data_dir,
        rate: tokio::sync::Mutex::new(tokio::time::Instant::now() - std::time::Duration::from_secs(5)),
        viewer_id: Mutex::new(None),
        addon_port: AtomicU16::new(47821),
        addon_running: AtomicBool::new(false),
        active_launch: Mutex::new(None),
        watching_cache: Mutex::new((0, Vec::new())),
        app: OnceLock::new(),
    };

    // Cargar token guardado (keyring o respaldo local)
    if let Some(tok) = read_stored_token(&state) {
        *state.token.lock().unwrap() = Some(tok);
    }

    Ok(state)
}

// ─────────────────────────── Token ───────────────────────────

fn fallback_token_path(state: &AppState) -> PathBuf {
    state.data_dir.join("token_fallback.txt")
}

fn read_stored_token(state: &AppState) -> Option<String> {
    // 1. Windows Credential Manager
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER) {
        if let Ok(pw) = entry.get_password() {
            if !pw.trim().is_empty() {
                return Some(pw);
            }
        }
    }
    // 2. Respaldo local
    if let Ok(tok) = fs::read_to_string(fallback_token_path(state)) {
        let tok = tok.trim().to_string();
        if !tok.is_empty() {
            return Some(tok);
        }
    }
    // 3. Migración desde la app Python (anilist_token.json)
    let mut dirs_to_try: Vec<PathBuf> = Vec::new();
    if let Ok(cwd) = std::env::current_dir() {
        dirs_to_try.push(cwd.clone());
        if let Some(p) = cwd.parent() {
            dirs_to_try.push(p.to_path_buf());
        }
        if let Some(p) = cwd.parent().and_then(|p| p.parent()) {
            dirs_to_try.push(p.to_path_buf());
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            dirs_to_try.push(dir.to_path_buf());
        }
    }
    for dir in dirs_to_try {
        let legacy = dir.join("anilist_token.json");
        if let Ok(raw) = fs::read_to_string(&legacy) {
            if let Ok(v) = serde_json::from_str::<Value>(&raw) {
                if let Some(tok) = v.get("token").and_then(|t| t.as_str()) {
                    let tok = tok.trim().to_string();
                    if !tok.is_empty() {
                        // Guardar en el almacén nuevo; no borramos el archivo legado.
                        let _ = save_token_to_store(state, &tok);
                        return Some(tok);
                    }
                }
            }
        }
    }
    None
}

pub fn save_token_to_store(state: &AppState, token: &str) -> Result<(), String> {
    let mut keyring_ok = false;
    // Se comprueba leyendo de nuevo: si el almacén no persiste (o falla), se usa el respaldo.
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER) {
        let written = entry.set_password(token).is_ok();
        let verified = written
            && entry
                .get_password()
                .map(|stored| stored == token)
                .unwrap_or(false);
        if verified {
            keyring_ok = true;
        }
    }
    // Respaldo (necesario en entornos sin Credential Manager)
    if !keyring_ok {
        fs::write(fallback_token_path(state), token)
            .map_err(|e| format!("No se pudo guardar el token: {e}"))?;
    } else {
        let _ = fs::remove_file(fallback_token_path(state));
    }
    Ok(())
}

pub fn clear_stored_token(state: &AppState) {
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER) {
        let _ = entry.delete_credential();
    }
    let _ = fs::remove_file(fallback_token_path(state));
}

pub fn current_token(state: &AppState) -> Option<String> {
    state.token.lock().unwrap().clone()
}

// ─────────────────────────── Cache ───────────────────────────

pub fn cache_get(state: &AppState, key: &str) -> Option<(Value, i64)> {
    let conn = state.db.lock().unwrap();
    let row: Option<(String, i64)> = conn
        .query_row(
            "SELECT value, expires_at FROM cache WHERE key = ?1",
            params![key],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()
        .ok()
        .flatten();
    row.and_then(|(v, exp)| serde_json::from_str::<Value>(&v).ok().map(|val| (val, exp)))
}

pub fn cache_set(state: &AppState, key: &str, value: &Value, ttl_secs: i64) {
    let now = now_secs();
    let text = match serde_json::to_string(value) {
        Ok(t) => t,
        Err(_) => return,
    };
    let conn = state.db.lock().unwrap();
    let _ = conn.execute(
        "INSERT INTO cache (key, value, updated_at, expires_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at, expires_at = excluded.expires_at",
        params![key, text, now, now + ttl_secs],
    );
}

pub fn cache_delete_like(state: &AppState, pattern: &str) {
    let conn = state.db.lock().unwrap();
    let _ = conn.execute("DELETE FROM cache WHERE key LIKE ?1", params![pattern]);
}

// ─────────────────────────── Settings ───────────────────────────

pub fn get_settings_map(state: &AppState) -> Value {
    let mut map: serde_json::Map<String, Value> = match default_settings() {
        Value::Object(m) => m,
        _ => serde_json::Map::new(),
    };
    let conn = state.db.lock().unwrap();
    if let Ok(mut stmt) = conn.prepare("SELECT key, value FROM settings") {
        if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))) {
            for row in rows.flatten() {
                if let Ok(v) = serde_json::from_str::<Value>(&row.1) {
                    map.insert(row.0, v);
                }
            }
        }
    }
    Value::Object(map)
}

pub fn get_setting(state: &AppState, key: &str) -> Value {
    let defaults = default_settings();
    let fallback = defaults.get(key).cloned().unwrap_or(Value::Null);
    let conn = state.db.lock().unwrap();
    let raw: Option<String> = conn
        .query_row("SELECT value FROM settings WHERE key = ?1", params![key], |r| r.get(0))
        .optional()
        .ok()
        .flatten();
    raw.and_then(|s| serde_json::from_str::<Value>(&s).ok())
        .unwrap_or(fallback)
}

pub fn set_setting(state: &AppState, key: &str, value: &Value) -> Result<(), String> {
    let text = serde_json::to_string(value).map_err(|e| e.to_string())?;
    let conn = state.db.lock().unwrap();
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, text],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[allow(dead_code)]
pub fn settings_snapshot(state: &AppState) -> HashMap<String, Value> {
    match get_settings_map(state) {
        Value::Object(m) => m.into_iter().collect(),
        _ => HashMap::new(),
    }
}
