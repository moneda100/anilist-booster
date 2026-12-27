use std::{collections::HashMap, time::Duration};

use rusqlite::params;
use serde_json::{json, Value};
use tauri::Emitter;

use crate::anilist::{gql_raw, save_entry};
use crate::state::{
    current_token, get_setting, now_ms, now_secs, set_setting, ActiveLaunch, AppState,
};

const FRIBB_URL: &str = "https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json";

fn extract_imdb_id(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut i = 0;
    while i + 2 < bytes.len() {
        if bytes[i] == b't' && bytes[i + 1] == b't' && bytes[i + 2].is_ascii_digit() {
            let mut j = i + 2;
            while j < bytes.len() && bytes[j].is_ascii_digit() {
                j += 1;
            }
            if j - i >= 9 {
                return Some(text[i..j].to_string());
            }
        }
        i += 1;
    }
    None
}

fn valid_imdb(id: &str) -> bool {
    let id = id.trim();
    id.starts_with("tt")
        && id.len() >= 9
        && id[2..].chars().all(|c| c.is_ascii_digit())
}

/// Descarga el conjunto de datos de Fribb (AniList ↔ IMDb/TMDB/etc.) y reconstruye el mapeo local.
pub async fn refresh_mapping(state: &AppState) -> Result<Value, String> {
    let resp = state
        .http
        .get(FRIBB_URL)
        .timeout(Duration::from_secs(90))
        .send()
        .await
        .map_err(|e| format!("No se pudo descargar el mapeo de Stremio: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("El servidor de mapeo respondió {}", resp.status()));
    }
    let data: Value = resp
        .json()
        .await
        .map_err(|e| format!("El mapeo descargado no es válido: {e}"))?;
    let arr = data
        .as_array()
        .ok_or_else(|| "El mapeo descargado tiene un formato inesperado.".to_string())?;

    let now = now_secs();
    let mut inserted = 0usize;
    {
        let mut conn = state.db.lock().unwrap();
        let tx = conn.transaction().map_err(|e| e.to_string())?;
        {
            let mut stmt_map = tx
                .prepare(
                    "INSERT INTO mapping (anilist_id, imdb_id, tmdb_id, stremio_type, title)
                     VALUES (?1, ?2, ?3, ?4, NULL)
                     ON CONFLICT(anilist_id) DO UPDATE SET imdb_id = excluded.imdb_id, tmdb_id = excluded.tmdb_id, stremio_type = excluded.stremio_type",
                )
                .map_err(|e| e.to_string())?;
            let mut stmt_alias = tx
                .prepare("INSERT OR IGNORE INTO mapping_imdb (imdb_id, anilist_id) VALUES (?1, ?2)")
                .map_err(|e| e.to_string())?;
            let mut stmt_clear_alias = tx
                .prepare("DELETE FROM mapping_imdb WHERE anilist_id = ?1")
                .map_err(|e| e.to_string())?;

            for item in arr {
                let anilist_id = match item.get("anilist_id").and_then(|v| v.as_i64()) {
                    Some(id) if id > 0 => id,
                    _ => continue,
                };
                let mut imdbs: Vec<String> = Vec::new();
                match item.get("imdb_id") {
                    Some(Value::Array(list)) => {
                        for v in list {
                            if let Some(s) = v.as_str() {
                                if valid_imdb(s) {
                                    imdbs.push(s.trim().to_string());
                                }
                            }
                        }
                    }
                    Some(Value::String(s)) => {
                        if valid_imdb(s) {
                            imdbs.push(s.trim().to_string());
                        }
                    }
                    _ => {}
                }
                if imdbs.is_empty() {
                    continue;
                }
                imdbs.sort();
                imdbs.dedup();
                let primary = imdbs[0].clone();

                let tmdb_id = item
                    .get("themoviedb_id")
                    .and_then(|v| {
                        v.as_i64()
                            .map(|n| n.to_string())
                            .or_else(|| {
                                v.get("tv")
                                    .and_then(|x| x.as_i64())
                                    .or_else(|| v.get("movie").and_then(|x| x.as_i64()))
                                    .map(|n| n.to_string())
                            })
                    });
                let raw_type = item.get("type").and_then(|v| v.as_str()).unwrap_or("TV");
                let stremio_type = if raw_type.eq_ignore_ascii_case("movie") { "movie" } else { "series" };

                let _ = stmt_clear_alias.execute(params![anilist_id]);
                let _ = stmt_map.execute(params![anilist_id, primary, tmdb_id, stremio_type]);
                for imdb in &imdbs {
                    let _ = stmt_alias.execute(params![imdb, anilist_id]);
                }
                inserted += 1;
            }
        }
        tx.commit().map_err(|e| e.to_string())?;
    }

    let count: i64 = {
        let conn = state.db.lock().unwrap();
        conn.query_row("SELECT COUNT(*) FROM mapping", [], |r| r.get(0)).unwrap_or(0)
    };
    let _ = set_setting(state, "mapping_updated_at", &json!(now));
    let _ = set_setting(state, "mapping_count", &json!(count));
    Ok(json!({ "count": count, "inserted": inserted, "updated_at": now }))
}

pub fn mapping_status(state: &AppState) -> Value {
    let count: i64 = {
        let conn = state.db.lock().unwrap();
        conn.query_row("SELECT COUNT(*) FROM mapping", [], |r| r.get(0)).unwrap_or(0)
    };
    let updated_at = get_setting(state, "mapping_updated_at");
    json!({
        "count": count,
        "updated_at": updated_at,
        "needs_update": count == 0
    })
}

pub fn get_mapping_for_media(state: &AppState, anilist_id: i64) -> Option<(String, String, Option<String>)> {
    let conn = state.db.lock().unwrap();
    conn.query_row(
        "SELECT imdb_id, stremio_type, title FROM mapping WHERE anilist_id = ?1",
        params![anilist_id],
        |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<String>>(2)?)),
    )
    .ok()
}

pub fn set_manual_mapping(
    state: &AppState,
    anilist_id: i64,
    imdb_id: &str,
    stremio_type: &str,
    title: Option<&str>,
) -> Result<Value, String> {
    let imdb = imdb_id.trim().to_lowercase();
    if !valid_imdb(&imdb) {
        return Err("El ID de IMDb debe tener el formato tt1234567.".into());
    }
    let st = if stremio_type.eq_ignore_ascii_case("movie") { "movie" } else { "series" };
    {
        let conn = state.db.lock().unwrap();
        conn.execute(
            "INSERT INTO mapping (anilist_id, imdb_id, tmdb_id, stremio_type, title) VALUES (?1, ?2, NULL, ?3, ?4)
             ON CONFLICT(anilist_id) DO UPDATE SET imdb_id = excluded.imdb_id, stremio_type = excluded.stremio_type, title = COALESCE(excluded.title, mapping.title)",
            params![anilist_id, imdb, st, title],
        )
        .map_err(|e| e.to_string())?;
        let _ = conn.execute(
            "INSERT OR IGNORE INTO mapping_imdb (imdb_id, anilist_id) VALUES (?1, ?2)",
            params![imdb, anilist_id],
        );
    }
    // Insertar también el alias nuevo (sin borrar los antiguos para no romper otros títulos)
    Ok(json!({ "anilist_id": anilist_id, "imdb_id": imdb, "stremio_type": st }))
}

/// Busca el ID de IMDb de un anime: primero en el mapeo local y, si no está,
/// en los enlaces externos de AniList (que suelen incluir IMDb).
pub async fn resolve_imdb(state: &AppState, anilist_id: i64) -> Result<Option<(String, String, String)>, String> {
    if let Some((imdb, stype, title)) = get_mapping_for_media(state, anilist_id) {
        let title = title.unwrap_or_else(|| "Anime".to_string());
        return Ok(Some((imdb, stype, title)));
    }
    let token = current_token(state);
    let query = r#"
      query ($id: Int) {
        Media(id: $id) {
          id type format
          title { romaji english }
          externalLinks { id url site type }
        }
      }"#;
    let data = gql_raw(state, query, json!({ "id": anilist_id }), token.as_deref()).await?;
    let media = data.get("Media").cloned().unwrap_or(Value::Null);
    if media.is_null() {
        return Ok(None);
    }
    let title = media
        .pointer("/title/romaji")
        .and_then(|v| v.as_str())
        .or_else(|| media.pointer("/title/english").and_then(|v| v.as_str()))
        .unwrap_or("Anime")
        .to_string();
    let stremio_type = if media.get("format").and_then(|v| v.as_str()) == Some("MOVIE") {
        "movie"
    } else {
        "series"
    };
    let mut found: Option<String> = None;
    if let Some(links) = media.get("externalLinks").and_then(|v| v.as_array()) {
        for link in links {
            let url = link.get("url").and_then(|v| v.as_str()).unwrap_or("");
            let site = link.get("site").and_then(|v| v.as_str()).unwrap_or("");
            if url.contains("imdb.com") || site.eq_ignore_ascii_case("imdb") {
                if let Some(imdb) = extract_imdb_id(url) {
                    found = Some(imdb);
                    break;
                }
            }
        }
    }
    if let Some(imdb) = found {
        {
            let conn = state.db.lock().unwrap();
            let _ = conn.execute(
                "INSERT INTO mapping (anilist_id, imdb_id, tmdb_id, stremio_type, title) VALUES (?1, ?2, NULL, ?3, ?4)
                 ON CONFLICT(anilist_id) DO UPDATE SET imdb_id = excluded.imdb_id, stremio_type = excluded.stremio_type, title = COALESCE(mapping.title, excluded.title)",
                params![anilist_id, imdb, stremio_type, title],
            );
            let _ = conn.execute(
                "INSERT OR IGNORE INTO mapping_imdb (imdb_id, anilist_id) VALUES (?1, ?2)",
                params![imdb, anilist_id],
            );
        }
        Ok(Some((imdb, stremio_type.to_string(), title)))
    } else {
        Ok(None)
    }
}

/// Abre Stremio en el título/episodio indicado y guarda una sesión activa para
/// relacionar los eventos del reproductor con este anime aunque el mapeo sea ambiguo.
pub async fn launch_stremio(state: &AppState, anilist_id: i64, episode: Option<i64>) -> Result<Value, String> {
    let resolved = resolve_imdb(state, anilist_id).await?;
    let (imdb, stremio_type, title) = resolved.ok_or_else(|| {
        "No se encontró un ID de IMDb para este título. Puedes añadir un mapeo manual en la sección de Stremio de la ficha.".to_string()
    })?;
    let episode = episode.unwrap_or(1).max(1);
    let (url, baseline_stremio, baseline_anilist) = if stremio_type == "movie" {
        (format!("stremio:///detail/movie/{imdb}"), 1, 1)
    } else {
        (
            format!("stremio:///detail/series/{imdb}/{imdb}:1:{episode}"),
            episode,
            episode,
        )
    };

    {
        let mut launch = state.active_launch.lock().unwrap();
        *launch = Some(ActiveLaunch {
            anilist_id,
            imdb_id: imdb.clone(),
            stremio_type: stremio_type.clone(),
            baseline_stremio_ep: baseline_stremio,
            baseline_anilist_ep: baseline_anilist,
            expires_at: now_secs() + 6 * 3600,
            title: title.clone(),
        });
    }

    if let Err(e) = open::that(&url) {
        return Err(format!(
            "No se pudo abrir Stremio automáticamente ({e}). Instala Stremio Desktop o abre esta URL manualmente: {url}"
        ));
    }
    Ok(json!({ "url": url, "imdb_id": imdb, "stremio_type": stremio_type, "episode": episode }))
}

fn insert_event(
    state: &AppState,
    action: &str,
    imdb_id: &str,
    video_id: &str,
    anilist_id: Option<i64>,
    title: &str,
    episode: Option<i64>,
    progress: f64,
    current_time: f64,
    duration: f64,
    result: &str,
) {
    let conn = state.db.lock().unwrap();
    let _ = conn.execute(
        "INSERT INTO stremio_events (created_at, action, imdb_id, video_id, anilist_id, title, episode, progress, \"current_time\", duration, result)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            now_secs(),
            action,
            imdb_id,
            video_id,
            anilist_id,
            title,
            episode,
            progress,
            current_time,
            duration,
            result
        ],
    );
}

fn parse_event_episode(video_id: &str, stremio_type: &str) -> i64 {
    if stremio_type == "movie" {
        return 1;
    }
    let parts: Vec<&str> = video_id.split(':').collect();
    if parts.len() >= 2 {
        if let Ok(ep) = parts[parts.len() - 1].parse::<i64>() {
            return ep.max(1);
        }
    }
    1
}

/// Intenta asociar un evento del reproductor de Stremio con un anime de AniList.
fn resolve_event_target(
    state: &AppState,
    imdb_id: &str,
    video_id: &str,
) -> Option<(i64, i64, String, &'static str)> {
    // 1. Sesión lanzada desde la app (prioridad, permite corregir desfases de episodios)
    {
        let launch = state.active_launch.lock().unwrap().clone();
        if let Some(l) = launch {
            if l.expires_at > now_secs() && (l.imdb_id == imdb_id || video_id.starts_with(&l.imdb_id)) {
                let event_ep = parse_event_episode(video_id, &l.stremio_type);
                let target_ep = if l.stremio_type == "movie" {
                    1
                } else {
                    (l.baseline_anilist_ep + (event_ep - l.baseline_stremio_ep)).max(1)
                };
                return Some((l.anilist_id, target_ep, l.title, "sesion"));
            }
        }
    }

    // 2. Mapeo IMDb → AniList
    let candidates: Vec<(i64, Option<String>)> = {
        let conn = state.db.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut stmt) = conn.prepare(
            "SELECT mi.anilist_id, m.title FROM mapping_imdb mi
             LEFT JOIN mapping m ON m.anilist_id = mi.anilist_id
             WHERE mi.imdb_id = ?1",
        ) {
            if let Ok(rows) = stmt.query_map(params![imdb_id], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, Option<String>>(1)?))
            }) {
                for row in rows.flatten() {
                    out.push(row);
                }
            }
        }
        out
    };
    if candidates.is_empty() {
        return None;
    }
    let chosen_id = if candidates.len() == 1 {
        candidates[0].0
    } else {
        // Varios animes comparten IMDb (temporadas divididas): preferir el que esté "Viendo"
        let mut watching: Option<i64> = None;
        {
            let conn = state.db.lock().unwrap();
            if let Ok(mut stmt) = conn.prepare("SELECT value FROM cache WHERE key LIKE 'list:%:ANIME'") {
                if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
                    for raw in rows.flatten() {
                        if let Ok(val) = serde_json::from_str::<Value>(&raw) {
                            // La caché guarda la respuesta GraphQL completa
                            // (MediaListCollection.lists[].entries), pero toleramos también un array plano.
                            let mut entries_refs: Vec<&Value> = Vec::new();
                            if let Some(arr) = val.as_array() {
                                entries_refs.extend(arr.iter());
                            } else if let Some(lists) = val
                                .pointer("/MediaListCollection/lists")
                                .and_then(|v| v.as_array())
                            {
                                for list in lists {
                                    if let Some(arr) =
                                        list.get("entries").and_then(|v| v.as_array())
                                    {
                                        entries_refs.extend(arr.iter());
                                    }
                                }
                            }
                            for entry in entries_refs {
                                let status =
                                    entry.get("status").and_then(|s| s.as_str()).unwrap_or("");
                                let media_id =
                                    entry.pointer("/media/id").and_then(|v| v.as_i64()).unwrap_or(0);
                                if (status == "CURRENT" || status == "REPEATING")
                                    && candidates.iter().any(|(id, _)| *id == media_id)
                                {
                                    watching = Some(media_id);
                                    break;
                                }
                            }
                            if watching.is_some() {
                                break;
                            }
                        }
                    }
                }
            };
        }
        match watching {
            Some(id) => id,
            None => return None,
        }
    };
    let title = candidates
        .iter()
        .find(|(id, _)| *id == chosen_id)
        .and_then(|(_, t)| t.clone())
        .unwrap_or_else(|| "Anime".to_string());
    let stremio_type = if video_id.contains(':') { "series" } else { "movie" };
    let event_ep = parse_event_episode(video_id, stremio_type);
    Some((chosen_id, event_ep, title, "mapeo"))
}

async fn sync_anilist_progress(
    state: &AppState,
    anilist_id: i64,
    target_ep: i64,
    mark_all: bool,
) -> (String, Option<i64>, String) {
    let token = match current_token(state) {
        Some(t) => t,
        None => return ("Sin sesión en AniList".into(), None, "Anime".into()),
    };
    let query = r#"
      query ($id: Int) {
        Media(id: $id) {
          id format status episodes
          title { romaji english }
          mediaListEntry { id status progress }
        }
      }"#;
    let data = match gql_raw(state, query, json!({ "id": anilist_id }), Some(&token)).await {
        Ok(d) => d,
        Err(e) => return (format!("Error de AniList: {e}"), None, "Anime".into()),
    };
    let media = data.get("Media").cloned().unwrap_or(Value::Null);
    if media.is_null() {
        return ("Anime no encontrado en AniList".into(), None, "Anime".into());
    }
    let title = media
        .pointer("/title/romaji")
        .and_then(|v| v.as_str())
        .or_else(|| media.pointer("/title/english").and_then(|v| v.as_str()))
        .unwrap_or("Anime")
        .to_string();
    let total = media.get("episodes").and_then(|v| v.as_i64()).unwrap_or(0);
    let total = if total <= 0 && media.get("format").and_then(|v| v.as_str()) == Some("MOVIE") {
        1
    } else {
        total
    };
    let target = if mark_all {
        // "Marcar todo como visto" desde la biblioteca de Stremio: completa el título.
        if total > 0 {
            total
        } else {
            return (
                "No se pudo marcar como visto: AniList no conoce el total de episodios".into(),
                None,
                title,
            );
        }
    } else if total > 0 {
        target_ep.min(total).max(1)
    } else {
        target_ep.max(1)
    };
    let prev_progress = media
        .pointer("/mediaListEntry/progress")
        .and_then(|v| v.as_i64())
        .unwrap_or(0);
    let prev_status = media
        .pointer("/mediaListEntry/status")
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string();

    if prev_progress >= target {
        return ("Ya tenías ese episodio registrado".into(), Some(target), title);
    }

    // ¿Ya se sincronizó antes este episodio?
    {
        let conn = state.db.lock().unwrap();
        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM stremio_synced WHERE anilist_id = ?1 AND episode = ?2",
                params![anilist_id, target],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if exists > 0 {
            return ("Episodio ya sincronizado".into(), Some(target), title);
        }
    }

    let mark_completed = get_setting(state, "stremio_mark_completed").as_bool().unwrap_or(true);
    let mark_watching = get_setting(state, "stremio_mark_watching").as_bool().unwrap_or(true);
    let new_status = if total > 0 && target >= total && mark_completed {
        "COMPLETED".to_string()
    } else if prev_status.is_empty() || prev_status == "PLANNING" || prev_status == "PAUSED" || prev_status == "DROPPED" {
        if mark_watching { "CURRENT".to_string() } else if prev_status.is_empty() { "CURRENT".to_string() } else { prev_status }
    } else {
        prev_status
    };

    let payload = json!({
        "mediaId": anilist_id,
        "progress": target,
        "status": new_status
    });
    match save_entry(state, payload).await {
        Ok(_) => {
            let conn = state.db.lock().unwrap();
            let _ = conn.execute(
                "INSERT INTO stremio_synced (anilist_id, episode, synced_at) VALUES (?1, ?2, ?3)
                 ON CONFLICT(anilist_id, episode) DO UPDATE SET synced_at = excluded.synced_at",
                params![anilist_id, target, now_secs()],
            );
            let status_es = match new_status.as_str() {
                "COMPLETED" => "Completado",
                "CURRENT" => "Viendo",
                _ => "Actualizado",
            };
            (format!("Sincronizado con AniList: Ep. {target} · {status_es}"), Some(target), title)
        }
        Err(e) => (format!("No se pudo guardar en AniList: {e}"), Some(target), title),
    }
}

/// Procesa un evento `player` del addon de Stremio.
pub async fn process_player_event(
    state: &AppState,
    _media_type: &str,
    video_id: &str,
    args: &HashMap<String, String>,
) {
    let action = args.get("action").map(|s| s.as_str()).unwrap_or("");
    let current_time: f64 = args.get("currentTime").and_then(|s| s.parse().ok()).unwrap_or(0.0);
    let duration: f64 = args.get("duration").and_then(|s| s.parse().ok()).unwrap_or(0.0);
    let fraction = if duration > 0.0 { (current_time / duration).clamp(0.0, 1.0) } else { 0.0 };
    let video_id_decoded = urlencoding::decode(video_id).map(|c| c.to_string()).unwrap_or_else(|_| video_id.to_string());
    let imdb_id = video_id_decoded.split(':').next().unwrap_or("").to_string();
    if !valid_imdb(&imdb_id) {
        return;
    }

    let threshold_pct = get_setting(state, "stremio_threshold").as_f64().unwrap_or(85.0);
    let meets = fraction * 100.0 >= threshold_pct;

    // Solo registramos cierres/paradas o pausas que ya superan el umbral.
    if action == "start" || (action != "stop" && !meets) {
        return;
    }

    let target = resolve_event_target(state, &imdb_id, &video_id_decoded);
    let Some((anilist_id, target_ep, mapped_title, origin)) = target else {
        if action == "stop" {
            insert_event(
                state, action, &imdb_id, &video_id_decoded, None, "", None, fraction,
                current_time, duration,
                "Sin asociación con AniList (añade un mapeo manual o ábrelo desde la app)",
            );
        }
        return;
    };

    // Evento sin umbral suficiente: solo se registra para información
    if !meets {
        insert_event(
            state, action, &imdb_id, &video_id_decoded, Some(anilist_id), &mapped_title,
            Some(target_ep), fraction, current_time, duration,
            &format!("Visto parcialmente ({} %)", (fraction * 100.0).round() as i64),
        );
        return;
    }

    let auto_update = get_setting(state, "stremio_auto_update").as_bool().unwrap_or(true);
    if !auto_update {
        insert_event(
            state, action, &imdb_id, &video_id_decoded, Some(anilist_id), &mapped_title,
            Some(target_ep), fraction, current_time, duration,
            "Sincronización automática desactivada",
        );
        return;
    }

    let (result, synced_ep, title) = sync_anilist_progress(state, anilist_id, target_ep, false).await;
    let final_title = if title == "Anime" { mapped_title } else { title };
    insert_event(
        state, action, &imdb_id, &video_id_decoded, Some(anilist_id), &final_title,
        synced_ep.or(Some(target_ep)), fraction, current_time, duration, &result,
    );

    if let Some(app) = state.app.get() {
        let _ = app.emit(
            "stremio-progress",
            json!({
                "anilist_id": anilist_id,
                "title": final_title,
                "episode": synced_ep,
                "result": result,
                "origin": origin,
                "progress": fraction,
                "timestamp": now_ms()
            }),
        );
    }
}

/// Procesa un evento `library` del addon de Stremio. Solo "watched" modifica el progreso:
/// marca como vistos los episodios indicados (o el título completo si no se especifica videoId).
pub async fn process_library_event(
    state: &AppState,
    _media_type: &str,
    item_id: &str,
    args: &HashMap<String, String>,
) {
    let action = args.get("action").map(|s| s.as_str()).unwrap_or("");
    if action != "watched" {
        return;
    }
    let decoded_item = urlencoding::decode(item_id)
        .map(|c| c.to_string())
        .unwrap_or_else(|_| item_id.to_string());
    let imdb_id = decoded_item.split(':').next().unwrap_or("").to_string();
    if !valid_imdb(&imdb_id) {
        return;
    }
    let mut targets: Vec<String> = Vec::new();
    if let Some(list) = args.get("videoId") {
        for part in list.split(',') {
            let trimmed = part.trim();
            if trimmed.is_empty() {
                continue;
            }
            let decoded = urlencoding::decode(trimmed)
                .map(|c| c.to_string())
                .unwrap_or_else(|_| trimmed.to_string());
            targets.push(decoded);
        }
    }
    // Si no se especifica `videoId`, Stremio marca el título completo como visto.
    let whole_item = targets.is_empty();
    if whole_item {
        targets.push(decoded_item.clone());
    }
    let auto_update = get_setting(state, "stremio_auto_update").as_bool().unwrap_or(true);
    for video_id in targets {
        let target = resolve_event_target(state, &imdb_id, &video_id);
        let Some((anilist_id, target_ep, mapped_title, _origin)) = target else {
            insert_event(
                state, "library:watched", &imdb_id, &video_id, None, "", None, 1.0, 0.0, 0.0,
                "Sin asociación con AniList (añade un mapeo manual o ábrelo desde la app)",
            );
            continue;
        };
        if !auto_update {
            insert_event(
                state, "library:watched", &imdb_id, &video_id, Some(anilist_id), &mapped_title,
                Some(target_ep), 1.0, 0.0, 0.0, "Sincronización automática desactivada",
            );
            continue;
        }
        let (result, synced_ep, title) =
            sync_anilist_progress(state, anilist_id, target_ep, whole_item).await;
        let final_title = if title == "Anime" { mapped_title } else { title };
        insert_event(
            state, "library:watched", &imdb_id, &video_id, Some(anilist_id), &final_title,
            synced_ep.or(Some(target_ep)), 1.0, 0.0, 0.0, &result,
        );
        if let Some(app) = state.app.get() {
            let _ = app.emit(
                "stremio-progress",
                json!({
                    "anilist_id": anilist_id,
                    "title": final_title,
                    "episode": synced_ep,
                    "result": result,
                    "origin": "biblioteca",
                    "progress": 1.0,
                    "timestamp": now_ms()
                }),
            );
        }
    }
}

pub fn get_activity(state: &AppState, limit: i64) -> Vec<Value> {
    let limit = limit.clamp(1, 200);
    let conn = state.db.lock().unwrap();
    let mut out = Vec::new();
    if let Ok(mut stmt) = conn.prepare(
        "SELECT id, created_at, action, imdb_id, video_id, anilist_id, title, episode, progress, \"current_time\", duration, result
         FROM stremio_events ORDER BY id DESC LIMIT ?1",
    ) {
        if let Ok(rows) = stmt.query_map(params![limit], |r| {
            Ok(json!({
                "id": r.get::<_, i64>(0)?,
                "created_at": r.get::<_, i64>(1)?,
                "action": r.get::<_, Option<String>>(2)?,
                "imdb_id": r.get::<_, Option<String>>(3)?,
                "video_id": r.get::<_, Option<String>>(4)?,
                "anilist_id": r.get::<_, Option<i64>>(5)?,
                "title": r.get::<_, Option<String>>(6)?,
                "episode": r.get::<_, Option<i64>>(7)?,
                "progress": r.get::<_, Option<f64>>(8)?,
                "current_time": r.get::<_, Option<f64>>(9)?,
                "duration": r.get::<_, Option<f64>>(10)?,
                "result": r.get::<_, Option<String>>(11)?,
            }))
        }) {
            for row in rows.flatten() {
                out.push(row);
            }
        }
    }
    out
}

#[allow(dead_code)]
pub fn last_mapping_update(state: &AppState) -> Option<i64> {
    get_setting(state, "mapping_updated_at").as_i64()
}
