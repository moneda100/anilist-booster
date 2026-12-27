use std::{
    collections::{HashMap, HashSet},
    sync::{atomic::Ordering, Arc},
};

use axum::{
    body::Body,
    extract::{Request, State},
    http::{Method, StatusCode},
    response::{IntoResponse, Response},
    Router,
};
use serde_json::{json, Value};
use tower_http::cors::CorsLayer;

use crate::anilist::get_user_list;
use crate::mapping::{get_activity, mapping_status, process_library_event, process_player_event};
use crate::state::{current_token, AppState};

fn manifest() -> Value {
    json!({
        "id": "org.anilistbooster.local",
        "version": "2.0.0",
        "name": "AniList Booster",
        "description": "Sincroniza con AniList el progreso de lo que ves en Stremio y muestra tus listas de AniList. Requiere que AniList Booster esté abierto.",
        "logo": "https://anilist.co/img/icons/android-chrome-512x512.png",
        "types": ["series", "movie"],
        "idPrefixes": ["tt"],
        "resources": [
            {
                "name": "catalog",
                "types": ["series"],
                "idPrefixes": ["tt"]
            },
            {
                "name": "player",
                "types": ["series", "movie"],
                "idPrefixes": ["tt"]
            },
            {
                "name": "library",
                "types": ["series", "movie"],
                "idPrefixes": ["tt"]
            }
        ],
        "catalogs": [
            {
                "type": "series",
                "id": "anilist_watching",
                "name": "AniList · Viendo",
                "extra": []
            },
            {
                "type": "series",
                "id": "anilist_planning",
                "name": "AniList · Planeados",
                "extra": []
            }
        ],
        "behaviorHints": {
            "configurable": false
        }
    })
}

fn parse_args(extra: &str, query: Option<&str>) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let pieces = extra
        .split('&')
        .chain(query.unwrap_or("").split('&'))
        .filter(|p| !p.trim().is_empty());
    for piece in pieces {
        let (k, v) = piece.split_once('=').unwrap_or((piece, ""));
        let k = urlencoding::decode(k).map(|c| c.to_string()).unwrap_or_else(|_| k.to_string());
        let v = urlencoding::decode(v).map(|c| c.to_string()).unwrap_or_else(|_| v.to_string());
        map.insert(k, v);
    }
    map
}

async fn catalog_metas(state: &Arc<AppState>, catalog_id: &str) -> Vec<Value> {
    let wanted_status = match catalog_id {
        "anilist_watching" => "CURRENT",
        "anilist_planning" => "PLANNING",
        _ => return Vec::new(),
    };
    if current_token(state).is_none() {
        return Vec::new();
    }
    let entries = match get_user_list(state, "ANIME", false).await {
        Ok(v) => v,
        Err(_) => return Vec::new(),
    };
    let mut metas = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    if let Some(list) = entries.as_array() {
        for entry in list {
            if entry.get("status").and_then(|s| s.as_str()).unwrap_or("") != wanted_status {
                continue;
            }
            let media = match entry.get("media") {
                Some(m) => m,
                None => continue,
            };
            let media_id = media.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
            if media_id == 0 {
                continue;
            }
            let Some((imdb, stremio_type, _)) = crate::mapping::get_mapping_for_media(state, media_id) else {
                continue;
            };
            if stremio_type != "series" || !seen.insert(imdb.clone()) {
                continue;
            }
            let title = media
                .pointer("/title/romaji")
                .and_then(|v| v.as_str())
                .or_else(|| media.pointer("/title/english").and_then(|v| v.as_str()))
                .unwrap_or("Anime");
            let poster = media
                .pointer("/coverImage/large")
                .and_then(|v| v.as_str())
                .or_else(|| media.pointer("/coverImage/medium").and_then(|v| v.as_str()))
                .unwrap_or("");
            let mut meta = json!({
                "id": imdb,
                "type": "series",
                "name": title,
                "poster": poster,
                "posterShape": "poster"
            });
            if let Some(bg) = media.get("bannerImage").and_then(|v| v.as_str()) {
                if let Some(obj) = meta.as_object_mut() {
                    obj.insert("background".into(), json!(bg));
                }
            }
            metas.push(meta);
        }
    }
    metas
}

fn json_response(status: StatusCode, value: Value) -> Response {
    Response::builder()
        .status(status)
        .header("content-type", "application/json; charset=utf-8")
        .header("access-control-allow-origin", "*")
        .body(Body::from(value.to_string()))
        .unwrap_or_else(|_| StatusCode::INTERNAL_SERVER_ERROR.into_response())
}

async fn addon_handler(State(state): State<Arc<AppState>>, req: Request) -> Response {
    if req.method() == Method::OPTIONS {
        return StatusCode::NO_CONTENT.into_response();
    }

    let raw_path = req.uri().path().trim_start_matches('/').to_string();
    let decoded = urlencoding::decode(&raw_path)
        .map(|c| c.into_owned())
        .unwrap_or_else(|_| raw_path.clone());
    let cleaned = decoded
        .strip_suffix(".json")
        .unwrap_or(&decoded)
        .to_string();
    let segs: Vec<&str> = cleaned.split('/').filter(|s| !s.is_empty()).collect();
    if segs.is_empty() {
        return json_response(StatusCode::NOT_FOUND, json!({ "error": "Recurso no encontrado" }));
    }
    let query = req.uri().query().map(|s| s.to_string());

    match segs[0] {
        "manifest" => json_response(StatusCode::OK, manifest()),
        "catalog" => {
            if segs.len() < 3 {
                return json_response(StatusCode::BAD_REQUEST, json!({ "metas": [] }));
            }
            let catalog_id = segs[2].split('&').next().unwrap_or(segs[2]);
            let metas = catalog_metas(&state, catalog_id).await;
            json_response(StatusCode::OK, json!({ "metas": metas }))
        }
        "player" => {
            if segs.len() < 3 {
                return json_response(StatusCode::OK, json!({ "ok": true }));
            }
            let media_type = segs[1].to_string();
            let video_id = segs[2].to_string();
            let extra = if segs.len() > 3 { segs[3..].join("/") } else { String::new() };
            let args = parse_args(&extra, query.as_deref());
            process_player_event(&state, &media_type, &video_id, &args).await;
            json_response(StatusCode::OK, json!({ "ok": true }))
        }
        "library" => {
            if segs.len() >= 3 {
                let media_type = segs[1].to_string();
                let item_id = segs[2].to_string();
                let extra = if segs.len() > 3 { segs[3..].join("/") } else { String::new() };
                let args = parse_args(&extra, query.as_deref());
                process_library_event(&state, &media_type, &item_id, &args).await;
            }
            json_response(StatusCode::OK, json!({ "ok": true }))
        }
        "meta" | "stream" | "subtitles" => {
            json_response(StatusCode::OK, json!({ "meta": null, "streams": [], "subtitles": [] }))
        }
        _ => json_response(StatusCode::NOT_FOUND, json!({ "error": "Recurso no encontrado" })),
    }
}

/// Inicia el servidor local del addon en 127.0.0.1 (puerto 47821 o siguiente disponible).
pub fn spawn_addon_server(state: Arc<AppState>) {
    tauri::async_runtime::spawn(async move {
        let router = Router::new()
            .fallback(addon_handler)
            .with_state(state.clone())
            .layer(CorsLayer::permissive());
        for port in 47821u16..=47840u16 {
            match tokio::net::TcpListener::bind(("127.0.0.1", port)).await {
                Ok(listener) => {
                    state.addon_port.store(port, Ordering::SeqCst);
                    state.addon_running.store(true, Ordering::SeqCst);
                    let _ = axum::serve(listener, router).await;
                    state.addon_running.store(false, Ordering::SeqCst);
                    break;
                }
                Err(_) => continue,
            }
        }
    });
}

pub fn stremio_status(state: &AppState) -> Value {
    let running = state.addon_running.load(Ordering::SeqCst);
    let port = state.addon_port.load(Ordering::SeqCst);
    let mapping = mapping_status(state);
    let launch = state.active_launch.lock().unwrap().clone();
    json!({
        "running": running,
        "port": port,
        "addon_url": format!("http://127.0.0.1:{port}/manifest.json"),
        "mapping": mapping,
        "active_launch": launch.map(|l| json!({
            "anilist_id": l.anilist_id,
            "imdb_id": l.imdb_id,
            "title": l.title,
            "expires_at": l.expires_at
        })),
        "activity": get_activity(state, 60)
    })
}
