use std::sync::Arc;
use std::time::Duration;

use chrono::{Local, TimeZone};
use rusqlite::params;
use serde_json::Value;

use crate::anilist::get_user_list;
use crate::state::{current_token, get_setting, now_secs, AppState};

fn send_notification(title: &str, body: &str) {
    let result = notify_rust::Notification::new()
        .summary(title)
        .body(body)
        .appname("AniList Booster")
        .show();
    if let Err(e) = result {
        eprintln!("[notificaciones] No se pudo mostrar la notificación: {e}");
    }
}

fn already_notified(state: &AppState, media_id: i64, episode: i64, kind: &str) -> bool {
    let conn = state.db.lock().unwrap();
    let inserted = conn
        .execute(
            "INSERT OR IGNORE INTO notified (anilist_id, episode, kind, created_at) VALUES (?1, ?2, ?3, ?4)",
            params![media_id, episode, kind, now_secs()],
        )
        .unwrap_or(0);
    inserted == 0
}

async fn check_airing_notifications(state: &Arc<AppState>) {
    if current_token(state).is_none() {
        return;
    }
    if !get_setting(state, "notifications_enabled").as_bool().unwrap_or(true) {
        return;
    }
    let before_min = get_setting(state, "notify_before_minutes").as_i64().unwrap_or(30).clamp(0, 720);
    let now = now_secs();

    // Refrescar la lista como máximo cada 15 minutos
    let cached = { state.watching_cache.lock().unwrap().clone() };
    let entries: Vec<Value> = if now - cached.0 < 900 {
        cached.1
    } else {
        match get_user_list(state, "ANIME", false).await {
            Ok(v) => {
                let arr = v.as_array().cloned().unwrap_or_default();
                *state.watching_cache.lock().unwrap() = (now, arr.clone());
                arr
            }
            Err(_) => cached.1,
        }
    };

    for entry in entries {
        let status = entry.get("status").and_then(|s| s.as_str()).unwrap_or("");
        if status != "CURRENT" && status != "REPEATING" {
            continue;
        }
        let media = match entry.get("media") {
            Some(m) => m,
            None => continue,
        };
        let airing = match media.get("nextAiringEpisode") {
            Some(a) if !a.is_null() => a,
            _ => continue,
        };
        let media_id = media.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
        let episode = airing.get("episode").and_then(|v| v.as_i64()).unwrap_or(0);
        let airing_at = airing.get("airingAt").and_then(|v| v.as_i64()).unwrap_or(0);
        if media_id == 0 || episode <= 0 || airing_at <= 0 {
            continue;
        }
        let title = media
            .pointer("/title/romaji")
            .and_then(|v| v.as_str())
            .or_else(|| media.pointer("/title/english").and_then(|v| v.as_str()))
            .unwrap_or("Anime");
        let display = media
            .pointer("/title/userPreferred")
            .and_then(|v| v.as_str())
            .unwrap_or(title);
        let notify_at = airing_at - before_min * 60;

        // Aviso previo al estreno
        if now >= notify_at && now < airing_at {
            if !already_notified(state, media_id, episode, "pre") {
                let time_label = Local
                    .timestamp_opt(airing_at, 0)
                    .single()
                    .map(|d| d.format("%H:%M").to_string())
                    .unwrap_or_else(|| "".to_string());
                let minutes_left = ((airing_at - now) + 30) / 60;
                let body = if minutes_left <= 1 {
                    format!("El episodio {episode} de {display} empieza ahora mismo ({time_label}).")
                } else {
                    format!("El episodio {episode} de {display} empieza en {minutes_left} min ({time_label}).")
                };
                send_notification(&format!("Próximo episodio · {display}"), &body);
            }
        }

        // Aviso de episodio ya emitido (ventana de 3 horas)
        if now >= airing_at && now < airing_at + 3 * 3600 {
            if !already_notified(state, media_id, episode, "release") {
                let body = format!("El episodio {episode} de {display} ya está disponible.");
                send_notification(&format!("Nuevo episodio · {display}"), &body);
            }
        }
    }
}

pub fn spawn_notifications_task(state: Arc<AppState>) {
    tauri::async_runtime::spawn(async move {
        // Pequeña espera inicial para que la app termine de arrancar
        tokio::time::sleep(Duration::from_secs(8)).await;
        loop {
            check_airing_notifications(&state).await;
            tokio::time::sleep(Duration::from_secs(60)).await;
        }
    });
}
