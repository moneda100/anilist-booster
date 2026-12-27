use std::collections::HashSet;
use std::time::Duration;

use serde_json::{json, Map, Value};

use crate::state::{
    cache_delete_like, cache_get, cache_set, clear_stored_token, current_token, now_secs,
    save_token_to_store, AppState,
};

const Q_VIEWER: &str = r#"
query {
  Viewer {
    id
    name
    avatar { large medium }
    bannerImage
    mediaListOptions { scoreFormat }
    statistics {
      anime {
        count meanScore minutesWatched episodesWatched
        genres { genre count minutesWatched }
        formats { format count }
        statuses { status count }
        scores { score count }
      }
      manga {
        count meanScore chaptersRead volumesRead
        genres { genre count }
        formats { format count }
      }
    }
    favourites {
      anime { nodes { id title { romaji english } coverImage { medium } } }
      manga { nodes { id title { romaji english } coverImage { medium } } }
    }
  }
}
"#;

const MEDIA_CARD_FIELDS: &str = r#"
fragment MediaCard on Media {
  id
  type
  title { romaji english native userPreferred }
  coverImage { extraLarge large medium color }
  bannerImage
  format
  status
  episodes
  chapters
  volumes
  duration
  averageScore
  meanScore
  popularity
  favourites
  genres
  isAdult
  season
  seasonYear
  startDate { year month day }
  nextAiringEpisode { airingAt timeUntilAiring episode }
}
"#;

const MEDIA_DETAIL_FIELDS: &str = r#"
fragment MediaDetail on Media {
  id
  type
  title { romaji english native userPreferred }
  coverImage { extraLarge large medium color }
  bannerImage
  description(asHtml: false)
  format
  status
  episodes
  chapters
  volumes
  duration
  averageScore
  meanScore
  popularity
  favourites
  genres
  tags { id name rank isMediaSpoiler }
  isAdult
  season
  seasonYear
  startDate { year month day }
  endDate { year month day }
  source
  countryOfOrigin
  synonyms
  siteUrl
  isFavourite
  trailer { id site thumbnail }
  studios(isMain: true) { nodes { id name } }
  nextAiringEpisode { airingAt timeUntilAiring episode }
  externalLinks { id url site type language }
  streamingEpisodes { title url site thumbnail }
  relations {
    edges {
      relationType(version: 2)
      node {
        id type format status averageScore
        title { romaji english }
        coverImage { medium }
      }
    }
  }
  recommendations(sort: RATING_DESC, perPage: 8) {
    nodes {
      rating
      mediaRecommendation {
        id type format averageScore
        title { romaji english }
        coverImage { medium }
      }
    }
  }
  mediaListEntry {
    id status progress progressVolumes score(format: POINT_100)
    notes repeat private
    startedAt { year month day }
    completedAt { year month day }
  }
}
"#;

fn q_search() -> String {
    format!(
        r#"
query ($page: Int, $perPage: Int, $search: String, $type: MediaType, $genre: String, $format: MediaFormat, $status: MediaStatus, $season: MediaSeason, $seasonYear: Int, $sort: [MediaSort], $isAdult: Boolean) {{
  Page(page: $page, perPage: $perPage) {{
    pageInfo {{ total currentPage lastPage hasNextPage }}
    media(search: $search, type: $type, genre: $genre, format: $format, status: $status, season: $season, seasonYear: $seasonYear, sort: $sort, isAdult: $isAdult) {{
      ...MediaCard
    }}
  }}
}}
{MEDIA_CARD_FIELDS}
"#
    )
}

fn q_list() -> String {
    format!(
        r#"
query ($userId: Int, $type: MediaType) {{
  MediaListCollection(userId: $userId, type: $type, sort: UPDATED_TIME_DESC) {{
    lists {{
      name
      status
      entries {{
        id status progress progressVolumes score(format: POINT_100) notes repeat private updatedAt
        startedAt {{ year month day }}
        completedAt {{ year month day }}
        media {{ ...MediaCard }}
      }}
    }}
  }}
}}
{MEDIA_CARD_FIELDS}
"#
    )
}

fn q_media() -> String {
    format!(
        r#"
query ($id: Int) {{
  Media(id: $id) {{
    ...MediaDetail
  }}
}}
{MEDIA_DETAIL_FIELDS}
"#
    )
}

fn q_airing(filter_by_ids: bool) -> String {
    let filter = if filter_by_ids {
        ", mediaId_in: $mediaIds"
    } else {
        ""
    };
    let var = if filter_by_ids {
        ", $mediaIds: [Int]"
    } else {
        ""
    };
    format!(
        r#"
query ($page: Int, $perPage: Int, $from: Int, $to: Int{var}) {{
  Page(page: $page, perPage: $perPage) {{
    pageInfo {{ hasNextPage currentPage lastPage total }}
    airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: TIME{filter}) {{
      id airingAt timeUntilAiring episode mediaId
      media {{ ...MediaCard }}
    }}
  }}
}}
{MEDIA_CARD_FIELDS}
"#
    )
}

const Q_SAVE_ENTRY: &str = r#"
mutation (
  $mediaId: Int, $status: MediaListStatus, $progress: Int, $progressVolumes: Int,
  $scoreRaw: Int, $notes: String, $repeat: Int, $private: Boolean,
  $startedAt: FuzzyDateInput, $completedAt: FuzzyDateInput
) {
  SaveMediaListEntry(
    mediaId: $mediaId, status: $status, progress: $progress, progressVolumes: $progressVolumes,
    scoreRaw: $scoreRaw, notes: $notes, repeat: $repeat, private: $private,
    startedAt: $startedAt, completedAt: $completedAt
  ) {
    id status progress progressVolumes score(format: POINT_100) notes repeat private updatedAt
    startedAt { year month day }
    completedAt { year month day }
  }
}
"#;

const Q_DELETE_ENTRY: &str = r#"
mutation ($id: Int) {
  DeleteMediaListEntry(id: $id) { deleted }
}
"#;

const Q_TOGGLE_FAV: &str = r#"
mutation ($animeId: Int, $mangaId: Int) {
  ToggleFavourite(animeId: $animeId, mangaId: $mangaId) {
    anime { pageInfo { total } }
    manga { pageInfo { total } }
  }
}
"#;

// ───────────────────────── Núcleo GraphQL ─────────────────────────

pub async fn gql_raw(
    state: &AppState,
    query: &str,
    variables: Value,
    token: Option<&str>,
) -> Result<Value, String> {
    const API: &str = "https://graphql.anilist.co";
    let mut last_err = String::from("Error de conexión con AniList");

    for attempt in 0..4u32 {
        // Limitador de peticiones: separa las llamadas para respetar el límite de AniList.
        {
            let mut gate = state.rate.lock().await;
            let next = *gate + Duration::from_millis(650);
            let now = tokio::time::Instant::now();
            if next > now {
                tokio::time::sleep(next - now).await;
            }
            *gate = tokio::time::Instant::now();
        }

        let mut req = state
            .http
            .post(API)
            .json(&json!({ "query": query, "variables": variables }));
        if let Some(t) = token {
            if !t.is_empty() {
                req = req.header("Authorization", format!("Bearer {t}"));
            }
        }

        match req.send().await {
            Ok(resp) => {
                let status = resp.status();
                let retry_after = resp
                    .headers()
                    .get("retry-after")
                    .and_then(|v| v.to_str().ok())
                    .and_then(|s| s.trim().parse::<u64>().ok());
                let text = resp.text().await.unwrap_or_default();
                let body: Option<Value> = serde_json::from_str(&text).ok();

                if status.is_success() {
                    if let Some(b) = &body {
                        if let Some(errors) = b.get("errors").and_then(|e| e.as_array()) {
                            let msg = errors
                                .iter()
                                .filter_map(|e| e.get("message").and_then(|m| m.as_str()))
                                .collect::<Vec<_>>()
                                .join("; ");
                            if msg.to_lowercase().contains("too many") {
                                last_err = "AniList limitó las peticiones temporalmente".into();
                                tokio::time::sleep(Duration::from_secs(2 + attempt as u64 * 2)).await;
                                continue;
                            }
                            return Err(translate_auth_error(&msg));
                        }
                        if let Some(data) = b.get("data") {
                            return Ok(data.clone());
                        }
                        return Err("Respuesta vacía de AniList".into());
                    }
                    last_err = "Respuesta inválida de AniList".into();
                } else if status.as_u16() == 429 || status.is_server_error() {
                    last_err = if status.as_u16() == 429 {
                        "AniList limitó las peticiones (429)".into()
                    } else {
                        format!("Error del servidor de AniList ({})", status.as_u16())
                    };
                    let wait = retry_after.unwrap_or(1 + attempt as u64 * 2).min(15);
                    tokio::time::sleep(Duration::from_secs(wait)).await;
                    continue;
                } else {
                    let msg = body
                        .as_ref()
                        .and_then(|b| b.get("errors"))
                        .and_then(|e| e.as_array())
                        .and_then(|a| a.first())
                        .and_then(|e| e.get("message"))
                        .and_then(|m| m.as_str())
                        .map(|s| translate_auth_error(s))
                        .unwrap_or_else(|| format!("Error de AniList ({})", status.as_u16()));
                    return Err(msg);
                }
            }
            Err(e) => {
                last_err = if e.is_timeout() {
                    "Tiempo de espera agotado al conectar con AniList".into()
                } else {
                    "Sin conexión con AniList".into()
                };
            }
        }
        if attempt < 3 {
            tokio::time::sleep(Duration::from_millis(800 * (attempt as u64 + 1))).await;
        }
    }
    Err(last_err)
}

fn translate_auth_error(msg: &str) -> String {
    let low = msg.to_lowercase();
    if low.contains("invalid token") || low.contains("unauthorized") || low.contains("not authenticated") {
        "Token de AniList inválido o caducado".into()
    } else if low.contains("too many") {
        "AniList limitó las peticiones temporalmente".into()
    } else if msg.trim().is_empty() {
        "Error desconocido de AniList".into()
    } else {
        msg.to_string()
    }
}

pub async fn gql_cached(
    state: &AppState,
    key: &str,
    ttl_secs: i64,
    refresh: bool,
    query: &str,
    variables: Value,
    token: Option<&str>,
) -> Result<Value, String> {
    let cached = cache_get(state, key);
    let now = now_secs();
    if !refresh {
        if let Some((val, exp)) = &cached {
            if now < *exp {
                return Ok(val.clone());
            }
        }
    }
    match gql_raw(state, query, variables, token).await {
        Ok(data) => {
            cache_set(state, key, &data, ttl_secs);
            Ok(data)
        }
        Err(e) => {
            let auth_error = e.contains("Token de AniList");
            if !auth_error {
                if let Some((val, _)) = cached {
                    return Ok(val);
                }
            }
            Err(e)
        }
    }
}

// ───────────────────────── Sesión y perfil ─────────────────────────

pub async fn get_viewer(state: &AppState, refresh: bool) -> Result<Value, String> {
    let token = current_token(state).ok_or_else(|| "No has iniciado sesión.".to_string())?;
    let data = gql_cached(state, "viewer", 300, refresh, Q_VIEWER, json!({}), Some(&token)).await?;
    let viewer = data.get("Viewer").cloned().unwrap_or(Value::Null);
    if viewer.is_null() {
        return Err("Token de AniList inválido o caducado".into());
    }
    if let Some(id) = viewer.get("id").and_then(|v| v.as_i64()) {
        *state.viewer_id.lock().unwrap() = Some(id);
    }
    Ok(viewer)
}

pub async fn login_with_token(state: &AppState, token_input: &str) -> Result<Value, String> {
    let token = token_input.trim().to_string();
    if token.is_empty() {
        return Err("Pega el token de acceso de AniList.".into());
    }
    let data = gql_raw(state, Q_VIEWER, json!({}), Some(&token))
        .await
        .map_err(|e| {
            if e.contains("Token de AniList") {
                "Token de AniList inválido. Copia de nuevo el token desde la página de autorización.".into()
            } else {
                e
            }
        })?;
    let viewer = data
        .get("Viewer")
        .cloned()
        .filter(|v| !v.is_null())
        .ok_or_else(|| "Token de AniList inválido o caducado".to_string())?;

    save_token_to_store(state, &token)?;
    *state.token.lock().unwrap() = Some(token);
    let viewer_id = viewer.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
    *state.viewer_id.lock().unwrap() = Some(viewer_id);
    // La caché "viewer" guarda la respuesta GraphQL completa ({ Viewer: {...} }),
    // igual que gql_cached; get_viewer espera esa misma forma.
    cache_set(state, "viewer", &json!({ "Viewer": viewer.clone() }), 300);
    cache_delete_like(state, "list:%");
    cache_delete_like(state, "schedule:%");
    cache_delete_like(state, "media:%");
    *state.watching_cache.lock().unwrap() = (0, Vec::new());
    Ok(viewer)
}

pub fn logout(state: &AppState) -> bool {
    clear_stored_token(state);
    *state.token.lock().unwrap() = None;
    *state.viewer_id.lock().unwrap() = None;
    cache_delete_like(state, "list:%");
    cache_delete_like(state, "media:%");
    cache_delete_like(state, "viewer");
    cache_delete_like(state, "schedule:%");
    *state.watching_cache.lock().unwrap() = (0, Vec::new());
    *state.active_launch.lock().unwrap() = None;
    true
}

pub async fn get_session(state: &AppState) -> Value {
    if current_token(state).is_none() {
        return json!({ "logged_in": false });
    }
    match get_viewer(state, false).await {
        Ok(viewer) => json!({ "logged_in": true, "viewer": viewer }),
        Err(e) => json!({ "logged_in": false, "error": e }),
    }
}

// ───────────────────────── Listas ─────────────────────────

pub async fn get_user_list(
    state: &AppState,
    media_type: &str,
    refresh: bool,
) -> Result<Value, String> {
    let token = current_token(state).ok_or_else(|| "No has iniciado sesión.".to_string())?;
    let viewer = get_viewer(state, false).await?;
    let viewer_id = viewer.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
    let key = format!("list:{viewer_id}:{media_type}");
    let query = q_list();
    let data = gql_cached(
        state,
        &key,
        120,
        refresh,
        &query,
        json!({ "userId": viewer_id, "type": media_type }),
        Some(&token),
    )
    .await?;

    let mut entries: Vec<Value> = Vec::new();
    let mut seen: HashSet<i64> = HashSet::new();
    if let Some(lists) = data
        .pointer("/MediaListCollection/lists")
        .and_then(|v| v.as_array())
    {
        for list in lists {
            if let Some(arr) = list.get("entries").and_then(|v| v.as_array()) {
                for entry in arr {
                    let id = entry.get("id").and_then(|v| v.as_i64()).unwrap_or(0);
                    if id == 0 || seen.contains(&id) {
                        continue;
                    }
                    // Solo listas de estado (no listas personalizadas sin estado)
                    if entry.get("status").map(|s| s.is_null()).unwrap_or(true) {
                        continue;
                    }
                    if entry.pointer("/media/id").is_none() {
                        continue;
                    }
                    seen.insert(id);
                    entries.push(entry.clone());
                }
            }
        }
    }
    entries.sort_by(|a, b| {
        let ua = a.get("updatedAt").and_then(|v| v.as_i64()).unwrap_or(0);
        let ub = b.get("updatedAt").and_then(|v| v.as_i64()).unwrap_or(0);
        ub.cmp(&ua)
    });
    Ok(Value::Array(entries))
}

// ───────────────────────── Búsqueda / descubrimiento ─────────────────────────

pub async fn search_media(state: &AppState, params: Value) -> Result<Value, String> {
    let page = params.get("page").and_then(|v| v.as_i64()).unwrap_or(1).max(1);
    let per_page = params.get("perPage").and_then(|v| v.as_i64()).unwrap_or(24).clamp(1, 50);
    let media_type = params
        .get("type")
        .and_then(|v| v.as_str())
        .unwrap_or("ANIME")
        .to_uppercase();
    let search = params
        .get("search")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let genre = params
        .get("genre")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let format = params
        .get("format")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let status = params
        .get("status")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let season = params
        .get("season")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let season_year = params.get("seasonYear").and_then(|v| v.as_i64());
    let sort_mode = params
        .get("sort")
        .and_then(|v| v.as_str())
        .unwrap_or(if search.is_some() { "search" } else { "popular" });
    let include_adult = params
        .get("includeAdult")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);

    let sort: Vec<&str> = match sort_mode {
        "trending" => vec!["TRENDING_DESC", "POPULARITY_DESC"],
        "score" => vec!["SCORE_DESC"],
        "popular" => vec!["POPULARITY_DESC"],
        "newest" => vec!["START_DATE_DESC"],
        "title" => vec!["TITLE_ROMAJI"],
        "favourites" => vec!["FAVOURITES_DESC"],
        "search" => {
            if search.is_some() {
                vec!["SEARCH_MATCH", "POPULARITY_DESC"]
            } else {
                vec!["POPULARITY_DESC"]
            }
        }
        _ => vec!["POPULARITY_DESC"],
    };

    // Clave de caché estable a partir de los parámetros relevantes
    let cache_key = format!(
        "search:{}:{}:{}:{}:{}:{}:{}:{}:{}:{}:{}",
        media_type,
        page,
        per_page,
        search.as_deref().unwrap_or(""),
        genre.as_deref().unwrap_or(""),
        format.as_deref().unwrap_or(""),
        status.as_deref().unwrap_or(""),
        season.as_deref().unwrap_or(""),
        season_year.map(|v| v.to_string()).unwrap_or_default(),
        sort_mode,
        include_adult
    );

    // Solo se envían las variables con valor: AniList devuelve resultados vacíos si
    // recibe `null` explícito en filtros opcionales como genre/format/status/season.
    let mut vars = Map::new();
    vars.insert("page".into(), json!(page));
    vars.insert("perPage".into(), json!(per_page));
    vars.insert("type".into(), json!(media_type));
    vars.insert("sort".into(), json!(sort));
    vars.insert("isAdult".into(), json!(include_adult));
    if let Some(v) = &search {
        vars.insert("search".into(), json!(v));
    }
    if let Some(v) = &genre {
        vars.insert("genre".into(), json!(v));
    }
    if let Some(v) = &format {
        vars.insert("format".into(), json!(v));
    }
    if let Some(v) = &status {
        vars.insert("status".into(), json!(v));
    }
    if let Some(v) = &season {
        vars.insert("season".into(), json!(v));
    }
    if let Some(v) = season_year {
        vars.insert("seasonYear".into(), json!(v));
    }
    let variables = Value::Object(vars);
    let query = q_search();
    let data = gql_cached(
        state,
        &cache_key,
        300,
        params.get("refresh").and_then(|v| v.as_bool()).unwrap_or(false),
        &query,
        variables,
        None,
    )
    .await?;
    Ok(data.get("Page").cloned().unwrap_or(Value::Null))
}

// ───────────────────────── Detalle ─────────────────────────

pub async fn get_media_details(
    state: &AppState,
    media_id: i64,
    refresh: bool,
) -> Result<Value, String> {
    let token = current_token(state);
    let viewer = state.viewer_id.lock().unwrap().unwrap_or(0);
    let key = format!("media:{viewer}:{media_id}");
    let query = q_media();
    let data = gql_cached(
        state,
        &key,
        600,
        refresh,
        &query,
        json!({ "id": media_id }),
        token.as_deref(),
    )
    .await?;
    let media = data.get("Media").cloned().unwrap_or(Value::Null);
    if media.is_null() {
        return Err("No se encontró el anime o manga solicitado.".into());
    }
    let desc = media
        .get("description")
        .and_then(|d| d.as_str())
        .unwrap_or("");
    let auto_translate = crate::state::get_setting(state, "synopsis_auto_translate")
        .as_bool()
        .unwrap_or(true);
    let synopsis = if auto_translate {
        crate::translation::synopsis_for(state, media_id, desc).await
    } else {
        crate::translation::synopsis_original(desc)
    };
    Ok(json!({ "media": media, "synopsis": synopsis }))
}

// ───────────────────────── Mutaciones ─────────────────────────

pub async fn save_entry(state: &AppState, input: Value) -> Result<Value, String> {
    let token = current_token(state).ok_or_else(|| "Inicia sesión para guardar cambios.".to_string())?;
    let mut vars = Map::new();
    let allowed = [
        "mediaId",
        "status",
        "progress",
        "progressVolumes",
        "scoreRaw",
        "notes",
        "repeat",
        "private",
        "startedAt",
        "completedAt",
    ];
    for key in allowed {
        if let Some(v) = input.get(key) {
            if !v.is_null() {
                vars.insert(key.to_string(), v.clone());
            }
        }
    }
    if !vars.contains_key("mediaId") {
        return Err("Falta el identificador del anime o manga.".into());
    }
    let data = gql_raw(state, Q_SAVE_ENTRY, Value::Object(vars), Some(&token)).await?;
    cache_delete_like(state, "list:%");
    cache_delete_like(state, "media:%");
    cache_delete_like(state, "schedule:%");
    *state.watching_cache.lock().unwrap() = (0, Vec::new());
    Ok(data.get("SaveMediaListEntry").cloned().unwrap_or(Value::Null))
}

pub async fn delete_entry(state: &AppState, entry_id: i64) -> Result<bool, String> {
    let token = current_token(state).ok_or_else(|| "Inicia sesión para borrar entradas.".to_string())?;
    let data = gql_raw(state, Q_DELETE_ENTRY, json!({ "id": entry_id }), Some(&token)).await?;
    cache_delete_like(state, "list:%");
    cache_delete_like(state, "media:%");
    cache_delete_like(state, "schedule:%");
    *state.watching_cache.lock().unwrap() = (0, Vec::new());
    Ok(data
        .pointer("/DeleteMediaListEntry/deleted")
        .and_then(|v| v.as_bool())
        .unwrap_or(true))
}

pub async fn toggle_favourite(state: &AppState, media_id: i64, media_type: &str) -> Result<Value, String> {
    let token = current_token(state).ok_or_else(|| "Inicia sesión para usar favoritos.".to_string())?;
    let vars = if media_type.eq_ignore_ascii_case("MANGA") {
        json!({ "mangaId": media_id })
    } else {
        json!({ "animeId": media_id })
    };
    let data = gql_raw(state, Q_TOGGLE_FAV, vars, Some(&token)).await?;
    cache_delete_like(state, "media:%");
    cache_delete_like(state, "viewer");
    Ok(data.get("ToggleFavourite").cloned().unwrap_or(Value::Null))
}

// ───────────────────────── Calendario de emisión ─────────────────────────

pub async fn get_airing_schedule(
    state: &AppState,
    days: i64,
    only_watching: bool,
    refresh: bool,
) -> Result<Value, String> {
    let days = days.clamp(1, 60);
    let viewer = if current_token(state).is_some() {
        get_viewer(state, false)
            .await
            .ok()
            .and_then(|v| v.get("id").and_then(|id| id.as_i64()))
            .unwrap_or(0)
    } else {
        0
    };

    let mut media_ids: Option<Vec<i64>> = None;
    if only_watching {
        if current_token(state).is_none() {
            return Err("Inicia sesión para ver el calendario de tu lista.".into());
        }
        let list = get_user_list(state, "ANIME", false).await?;
        let mut ids: Vec<i64> = Vec::new();
        if let Some(entries) = list.as_array() {
            for entry in entries {
                let status = entry.get("status").and_then(|s| s.as_str()).unwrap_or("");
                if status == "CURRENT" || status == "REPEATING" {
                    if let Some(id) = entry.pointer("/media/id").and_then(|v| v.as_i64()) {
                        ids.push(id);
                    }
                }
            }
        }
        ids.sort_unstable();
        ids.dedup();
        if ids.is_empty() {
            return Ok(json!([]));
        }
        media_ids = Some(ids);
    }

    let cache_key = format!(
        "schedule:{viewer}:{days}:{}",
        if only_watching { "watching" } else { "all" }
    );
    let now = now_secs();
    let from = now - 120;
    let to = now + days * 86400;
    let query = q_airing(media_ids.is_some());
    let max_pages: i64 = if only_watching { 6 } else { 16 };
    let per_page = 50i64;
    let mut all: Vec<Value> = Vec::new();
    let mut page = 1i64;

    loop {
        let mut page_vars = json!({
            "page": page,
            "perPage": per_page,
            "from": from,
            "to": to,
        });
        if let Some(ids) = &media_ids {
            page_vars["mediaIds"] = json!(ids);
        }
        let page_key = format!("{cache_key}:p{page}");
        let data = gql_cached(
            state,
            &page_key,
            300,
            refresh,
            &query,
            page_vars,
            None,
        )
        .await?;
        let schedules = data
            .pointer("/Page/airingSchedules")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();
        let has_next = data
            .pointer("/Page/pageInfo/hasNextPage")
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        let count = schedules.len();
        all.extend(schedules);
        if !has_next || count < per_page as usize || page >= max_pages {
            break;
        }
        page += 1;
    }

    all.sort_by_key(|s| s.get("airingAt").and_then(|v| v.as_i64()).unwrap_or(0));
    Ok(Value::Array(all))
}
