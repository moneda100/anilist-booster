use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager, State};

use crate::addon::stremio_status;
use crate::anilist;
use crate::mapping;
use crate::state::{cache_delete_like, get_settings_map, set_setting, AppState};

type SharedState<'a> = State<'a, Arc<AppState>>;

#[tauri::command]
pub async fn get_session(state: SharedState<'_>) -> Result<Value, String> {
    Ok(anilist::get_session(state.inner().as_ref()).await)
}

#[tauri::command]
pub async fn login(state: SharedState<'_>, token: String) -> Result<Value, String> {
    anilist::login_with_token(state.inner().as_ref(), &token).await
}

#[tauri::command]
pub fn logout(state: SharedState<'_>) -> bool {
    anilist::logout(state.inner().as_ref())
}

#[tauri::command]
pub async fn get_viewer(state: SharedState<'_>, refresh: Option<bool>) -> Result<Value, String> {
    anilist::get_viewer(state.inner().as_ref(), refresh.unwrap_or(false)).await
}

#[tauri::command]
pub async fn get_user_list(
    state: SharedState<'_>,
    list_type: String,
    refresh: Option<bool>,
) -> Result<Value, String> {
    anilist::get_user_list(state.inner().as_ref(), &list_type, refresh.unwrap_or(false)).await
}

#[tauri::command]
pub async fn search_media(state: SharedState<'_>, params: Value) -> Result<Value, String> {
    anilist::search_media(state.inner().as_ref(), params).await
}

#[tauri::command]
pub async fn get_media_details(
    state: SharedState<'_>,
    media_id: i64,
    refresh: Option<bool>,
) -> Result<Value, String> {
    anilist::get_media_details(state.inner().as_ref(), media_id, refresh.unwrap_or(false)).await
}

#[tauri::command]
pub async fn save_entry(state: SharedState<'_>, input: Value) -> Result<Value, String> {
    anilist::save_entry(state.inner().as_ref(), input).await
}

#[tauri::command]
pub async fn delete_entry(state: SharedState<'_>, entry_id: i64) -> Result<bool, String> {
    anilist::delete_entry(state.inner().as_ref(), entry_id).await
}

#[tauri::command]
pub async fn toggle_favourite(
    state: SharedState<'_>,
    media_id: i64,
    media_type: String,
) -> Result<Value, String> {
    anilist::toggle_favourite(state.inner().as_ref(), media_id, &media_type).await
}

#[tauri::command]
pub async fn get_airing_schedule(
    state: SharedState<'_>,
    days: i64,
    only_watching: bool,
    refresh: Option<bool>,
) -> Result<Value, String> {
    anilist::get_airing_schedule(
        state.inner().as_ref(),
        days,
        only_watching,
        refresh.unwrap_or(false),
    )
    .await
}

#[tauri::command]
pub fn get_settings(state: SharedState<'_>) -> Value {
    get_settings_map(state.inner().as_ref())
}

#[tauri::command]
pub fn save_setting(state: SharedState<'_>, key: String, value: Value) -> Result<bool, String> {
    set_setting(state.inner().as_ref(), &key, &value)?;
    Ok(true)
}

#[tauri::command]
pub fn get_stremio_status(state: SharedState<'_>) -> Value {
    stremio_status(state.inner().as_ref())
}

#[tauri::command]
pub async fn refresh_mapping(state: SharedState<'_>) -> Result<Value, String> {
    mapping::refresh_mapping(state.inner().as_ref()).await
}

#[tauri::command]
pub fn get_mapping_for_media(state: SharedState<'_>, anilist_id: i64) -> Value {
    match mapping::get_mapping_for_media(state.inner().as_ref(), anilist_id) {
        Some((imdb_id, stremio_type, title)) => {
            json!({ "mapped": true, "imdb_id": imdb_id, "stremio_type": stremio_type, "title": title })
        }
        None => json!({ "mapped": false }),
    }
}

#[tauri::command]
pub fn set_manual_mapping(
    state: SharedState<'_>,
    anilist_id: i64,
    imdb_id: String,
    stremio_type: String,
    title: Option<String>,
) -> Result<Value, String> {
    mapping::set_manual_mapping(
        state.inner().as_ref(),
        anilist_id,
        &imdb_id,
        &stremio_type,
        title.as_deref(),
    )
}

#[tauri::command]
pub async fn launch_stremio(
    state: SharedState<'_>,
    anilist_id: i64,
    episode: Option<i64>,
) -> Result<Value, String> {
    mapping::launch_stremio(state.inner().as_ref(), anilist_id, episode).await
}

#[tauri::command]
pub fn open_url(url: String) -> Result<bool, String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
        || trimmed.starts_with("stremio://"))
    {
        return Err("Enlace no permitido.".into());
    }
    open::that(trimmed).map_err(|e| format!("No se pudo abrir el enlace: {e}"))?;
    Ok(true)
}

#[tauri::command]
pub fn open_data_folder(state: SharedState<'_>) -> Result<bool, String> {
    open::that(&state.inner().data_dir).map_err(|e| format!("No se pudo abrir la carpeta: {e}"))?;
    Ok(true)
}

#[tauri::command]
pub fn window_action(
    app: AppHandle,
    state: SharedState<'_>,
    action: String,
) -> Result<bool, String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "Ventana principal no encontrada".to_string())?;
    match action.as_str() {
        "minimize" => window.minimize().map_err(|e| e.to_string())?,
        "maximize" => {
            if window.is_maximized().map_err(|e| e.to_string())? {
                window.unmaximize().map_err(|e| e.to_string())?;
            } else {
                window.maximize().map_err(|e| e.to_string())?;
            }
        }
        "close" => {
            let to_tray = crate::state::get_setting(state.inner().as_ref(), "close_to_tray")
                .as_bool()
                .unwrap_or(true);
            if to_tray {
                window.hide().map_err(|e| e.to_string())?;
            } else {
                app.exit(0);
            }
        }
        "quit" => app.exit(0),
        _ => return Err("Acción de ventana no válida".into()),
    }
    Ok(true)
}

#[tauri::command]
pub fn clear_cache(state: SharedState<'_>) -> bool {
    cache_delete_like(state.inner().as_ref(), "%");
    true
}

#[tauri::command]
pub fn test_notification() -> bool {
    let _ = notify_rust::Notification::new()
        .summary("AniList Booster")
        .body("Las notificaciones de escritorio funcionan correctamente.")
        .appname("AniList Booster")
        .show();
    true
}

#[tauri::command]
pub fn get_app_info(state: SharedState<'_>) -> Value {
    json!({
        "version": env!("CARGO_PKG_VERSION"),
        "data_dir": state.inner().data_dir.to_string_lossy(),
    })
}

fn ics_escape(text: &str) -> String {
    text.replace('\\', "\\\\")
        .replace(';', "\\;")
        .replace(',', "\\,")
        .replace('\n', "\\n")
}

fn format_ics_time(ts: i64) -> String {
    match DateTime::<Utc>::from_timestamp(ts, 0) {
        Some(dt) => dt.format("%Y%m%dT%H%M%SZ").to_string(),
        None => String::new(),
    }
}

#[tauri::command]
pub async fn export_airing_ics(state: SharedState<'_>, days: i64) -> Result<Value, String> {
    let st = state.inner().as_ref();
    let days = days.clamp(1, 30);
    let schedule = anilist::get_airing_schedule(st, days, false, false).await?;
    let events = schedule.as_array().cloned().unwrap_or_default();
    let mut lines: Vec<String> = vec![
        "BEGIN:VCALENDAR".into(),
        "VERSION:2.0".into(),
        "PRODID:-//AniList Booster//Calendario de estrenos//ES".into(),
        "CALSCALE:GREGORIAN".into(),
        "X-WR-CALNAME:AniList Booster · Estrenos".into(),
        "X-WR-TIMEZONE:UTC".into(),
    ];
    let now_stamp = format_ics_time(crate::state::now_secs());
    let mut count = 0usize;
    for ev in events {
        let airing_at = ev.get("airingAt").and_then(|v| v.as_i64()).unwrap_or(0);
        let episode = ev.get("episode").and_then(|v| v.as_i64()).unwrap_or(0);
        let media_id = ev.get("mediaId").and_then(|v| v.as_i64()).unwrap_or(0);
        let title = ev
            .pointer("/media/title/romaji")
            .and_then(|v| v.as_str())
            .or_else(|| ev.pointer("/media/title/english").and_then(|v| v.as_str()))
            .unwrap_or("Anime");
        if airing_at <= 0 {
            continue;
        }
        let start = format_ics_time(airing_at);
        let end = format_ics_time(airing_at + 30 * 60);
        lines.push("BEGIN:VEVENT".into());
        lines.push(format!("UID:anilist-{media_id}-{episode}-{airing_at}@anilistbooster"));
        lines.push(format!("DTSTAMP:{now_stamp}"));
        lines.push(format!("DTSTART:{start}"));
        lines.push(format!("DTEND:{end}"));
        lines.push(format!("SUMMARY:{}", ics_escape(&format!("{title} · Episodio {episode}"))));
        lines.push(format!(
            "DESCRIPTION:{}",
            ics_escape(&format!(
                "Estreno del episodio {episode} de {title}.\nhttps://anilist.co/anime/{media_id}"
            ))
        ));
        lines.push(format!("URL:https://anilist.co/anime/{media_id}"));
        lines.push("END:VEVENT".into());
        count += 1;
    }
    lines.push("END:VCALENDAR".into());
    let content = lines.join("\r\n");

    let mut dir = dirs::download_dir().unwrap_or_else(|| st.data_dir.clone());
    if !dir.exists() {
        dir = st.data_dir.clone();
    }
    let path = dir.join("anilist-booster-estrenos.ics");
    std::fs::write(&path, content).map_err(|e| format!("No se pudo escribir el archivo .ics: {e}"))?;
    Ok(json!({ "path": path.to_string_lossy(), "count": count }))
}
