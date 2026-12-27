use rusqlite::params;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::time::Duration;

use crate::state::{now_secs, AppState};

const GOOGLE_URL: &str = "https://clients5.google.com/translate_a/t";
const MYMEMORY_URL: &str = "https://api.mymemory.translated.net/get";

pub fn clean_description(raw: &str) -> String {
    if raw.trim().is_empty() {
        return String::new();
    }
    let mut s = raw.to_string();
    // Saltos de línea
    for needle in ["<br />", "<br/>", "<br>", "<br >", "</p>", "</div>"] {
        s = s.replace(needle, "\n");
    }
    s = s.replace("<i>", "").replace("</i>", "").replace("<b>", "").replace("</b>", "");
    // Eliminar cualquier etiqueta HTML restante
    let mut out = String::with_capacity(s.len());
    let mut in_tag = false;
    for ch in s.chars() {
        match ch {
            '<' => in_tag = true,
            '>' => {
                in_tag = false;
            }
            _ if !in_tag => out.push(ch),
            _ => {}
        }
    }
    // Entidades HTML habituales
    let entities = [
        ("&amp;", "&"),
        ("&lt;", "<"),
        ("&gt;", ">"),
        ("&quot;", "\""),
        ("&#039;", "'"),
        ("&#39;", "'"),
        ("&apos;", "'"),
        ("&nbsp;", " "),
        ("&mdash;", "—"),
        ("&ndash;", "–"),
        ("&hellip;", "…"),
        ("&rsquo;", "’"),
        ("&lsquo;", "‘"),
        ("&ldquo;", "“"),
        ("&rdquo;", "”"),
        ("&eacute;", "é"),
        ("&aacute;", "á"),
        ("&iacute;", "í"),
        ("&oacute;", "ó"),
        ("&uacute;", "ú"),
        ("&ntilde;", "ñ"),
    ];
    for (from, to) in entities {
        out = out.replace(from, to);
    }
    // Entidades numéricas (&#123;)
    let mut decoded = String::with_capacity(out.len());
    let chars: Vec<char> = out.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '&' && i + 1 < chars.len() && chars[i + 1] == '#' {
            let mut j = i + 2;
            while j < chars.len() && chars[j].is_ascii_digit() && j - i < 10 {
                j += 1;
            }
            if j < chars.len() && chars[j] == ';' && j > i + 2 {
                let num: String = chars[i + 2..j].iter().collect();
                if let Ok(code) = num.parse::<u32>() {
                    if let Some(c) = char::from_u32(code) {
                        decoded.push(c);
                        i = j + 1;
                        continue;
                    }
                }
            }
        }
        decoded.push(chars[i]);
        i += 1;
    }
    // Normalizar espacios y saltos de línea
    let mut lines: Vec<String> = Vec::new();
    for line in decoded.replace('\r', "").split('\n') {
        let cleaned = line.split_whitespace().collect::<Vec<_>>().join(" ");
        if cleaned.is_empty() {
            if !lines.last().map(|l| l.is_empty()).unwrap_or(true) {
                lines.push(String::new());
            }
        } else {
            lines.push(cleaned);
        }
    }
    while lines.last().map(|l| l.is_empty()).unwrap_or(false) {
        lines.pop();
    }
    while lines.first().map(|l| l.is_empty()).unwrap_or(false) {
        lines.remove(0);
    }
    lines.join("\n").trim().to_string()
}

fn hash_text(text: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(text.as_bytes());
    format!("{:x}", hasher.finalize())
}

fn looks_spanish(text: &str) -> bool {
    let low = format!(" {} ", text.to_lowercase());
    let es_words = [
        " que ", " el ", " la ", " los ", " las ", " una ", " uno ", " con ", " para ",
        " por ", " como ", " pero ", " sus ", " está ", " son ", " del ", " al ", " se ",
        " lo ", " le ", " más ", " también ", " cuando ", " donde ", " este ", " esta ",
    ];
    let en_words = [
        " the ", " and ", " of ", " to ", " in ", " is ", " that ", " with ", " for ",
        " his ", " her ", " their ", " have ", " has ", " was ", " were ", " from ",
        " after ", " when ", " while ", " who ", " will ", " but ", " him ", " she ",
    ];
    let es = es_words.iter().filter(|w| low.contains(**w)).count();
    let en = en_words.iter().filter(|w| low.contains(**w)).count();
    es >= 2 && es > en
}

fn split_text(text: &str, max_chars: usize) -> Vec<String> {
    let chars: Vec<char> = text.chars().collect();
    let mut chunks = Vec::new();
    let mut start = 0usize;
    while start < chars.len() {
        while start < chars.len() && chars[start].is_whitespace() {
            start += 1;
        }
        if start >= chars.len() {
            break;
        }
        let remaining = chars.len() - start;
        if remaining <= max_chars {
            let chunk: String = chars[start..].iter().collect();
            chunks.push(chunk.trim().to_string());
            break;
        }
        // Buscar un buen punto de corte en la segunda mitad del fragmento
        let limit = start + max_chars;
        let mut cut = None;
        let min_cut = start + max_chars / 2;
        for idx in (min_cut..limit).rev() {
            let c = chars[idx];
            if c == '.' || c == '!' || c == '?' || c == '\n' {
                cut = Some(idx + 1);
                break;
            }
        }
        let cut = cut.or_else(|| {
            for idx in (min_cut..limit).rev() {
                if chars[idx].is_whitespace() {
                    return Some(idx);
                }
            }
            None
        });
        let end = cut.unwrap_or(limit);
        let chunk: String = chars[start..end].iter().collect();
        let trimmed = chunk.trim();
        if !trimmed.is_empty() {
            chunks.push(trimmed.to_string());
        }
        start = end;
    }
    chunks
}

fn extract_google_text(v: &Value) -> Option<String> {
    match v {
        Value::String(s) => Some(s.clone()),
        Value::Array(a) => a.first().and_then(extract_google_text),
        _ => None,
    }
}

async fn translate_google(state: &AppState, text: &str) -> Result<String, String> {
    let resp = state
        .http
        .get(GOOGLE_URL)
        .query(&[
            ("client", "dict-chrome-ex"),
            ("sl", "auto"),
            ("tl", "es"),
            ("q", text),
        ])
        .timeout(Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("translate google: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("translate google status {}", resp.status()));
    }
    let v: Value = resp.json().await.map_err(|e| format!("translate google json: {e}"))?;
    let out = extract_google_text(&v).ok_or_else(|| "translate google: respuesta vacía".to_string())?;
    if out.trim().is_empty() {
        return Err("translate google: texto vacío".into());
    }
    Ok(out)
}

async fn translate_mymemory(state: &AppState, text: &str) -> Result<String, String> {
    let resp = state
        .http
        .get(MYMEMORY_URL)
        .query(&[("q", text), ("langpair", "en|es")])
        .timeout(Duration::from_secs(15))
        .send()
        .await
        .map_err(|e| format!("translate mymemory: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("translate mymemory status {}", resp.status()));
    }
    let v: Value = resp.json().await.map_err(|e| format!("translate mymemory json: {e}"))?;
    if let Some(status) = v.get("responseStatus").and_then(|s| s.as_i64()) {
        if status != 200 {
            return Err(format!("translate mymemory status {status}"));
        }
    }
    let out = v
        .pointer("/responseData/translatedText")
        .and_then(|s| s.as_str())
        .unwrap_or("")
        .to_string();
    let low = out.to_lowercase();
    if out.trim().is_empty() || low.contains("mymemory warning") || low.contains("query length limit") {
        return Err("translate mymemory: límite alcanzado".into());
    }
    Ok(out)
}

async fn translate_paragraph_google(state: &AppState, paragraph: &str) -> Result<String, String> {
    let chunks = split_text(paragraph, 1400);
    let mut parts = Vec::new();
    for chunk in chunks {
        let translated = translate_google(state, &chunk).await?;
        parts.push(translated.trim().to_string());
        tokio::time::sleep(Duration::from_millis(80)).await;
    }
    Ok(parts.join(" "))
}

async fn translate_paragraph_mymemory(state: &AppState, paragraph: &str) -> Result<String, String> {
    let chunks = split_text(paragraph, 450);
    let mut parts = Vec::new();
    for chunk in chunks {
        let translated = translate_mymemory(state, &chunk).await?;
        parts.push(translated.trim().to_string());
        tokio::time::sleep(Duration::from_millis(120)).await;
    }
    Ok(parts.join(" "))
}

async fn translate_auto(state: &AppState, text: &str) -> Result<(String, String), String> {
    let paragraphs: Vec<&str> = text.split("\n\n").filter(|p| !p.trim().is_empty()).collect();
    if paragraphs.is_empty() {
        return Err("Sin texto para traducir".into());
    }

    // 1) Google (sin clave). 2) Respaldo MyMemory.
    match translate_with(state, &paragraphs, true).await {
        Ok(text) => Ok((text, "google".into())),
        Err(google_err) => match translate_with(state, &paragraphs, false).await {
            Ok(text) => Ok((text, "mymemory".into())),
            Err(mm_err) => Err(format!("{google_err} | {mm_err}")),
        },
    }
}

async fn translate_with(
    state: &AppState,
    paragraphs: &[&str],
    google: bool,
) -> Result<String, String> {
    let mut translated_paragraphs = Vec::new();
    for p in paragraphs {
        let normalized = p.replace('\n', " ");
        let res = if google {
            translate_paragraph_google(state, &normalized).await
        } else {
            translate_paragraph_mymemory(state, &normalized).await
        }?;
        translated_paragraphs.push(res);
    }
    Ok(translated_paragraphs.join("\n\n"))
}

fn db_get_translation(state: &AppState, media_id: i64, hash: &str) -> Option<(String, String)> {
    let conn = state.db.lock().unwrap();
    conn.query_row(
        "SELECT text, provider FROM translations WHERE media_id = ?1 AND source_hash = ?2",
        params![media_id, hash],
        |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)),
    )
    .ok()
}

fn db_save_translation(state: &AppState, media_id: i64, hash: &str, text: &str, provider: &str) {
    let conn = state.db.lock().unwrap();
    let _ = conn.execute(
        "INSERT INTO translations (media_id, source_hash, text, provider, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(media_id) DO UPDATE SET source_hash = excluded.source_hash, text = excluded.text, provider = excluded.provider, updated_at = excluded.updated_at",
        params![media_id, hash, text, provider, now_secs()],
    );
}

/// Sinopsis sin traducir (cuando la traducción automática está desactivada).
pub fn synopsis_original(description: &str) -> Value {
    let clean = clean_description(description);
    if clean.is_empty() {
        return json!({
            "text": "Sin sinopsis disponible.",
            "original": "",
            "translated": false,
            "provider": "none"
        });
    }
    let original = clean.clone();
    json!({
        "text": clean,
        "original": original,
        "translated": false,
        "provider": "original"
    })
}

/// Devuelve la sinopsis en español. Nunca falla: si la traducción no está disponible,
/// devuelve el texto original limpio con `translated: false`.
pub async fn synopsis_for(state: &AppState, media_id: i64, description: &str) -> Value {
    let clean = clean_description(description);
    if clean.is_empty() {
        return json!({
            "text": "Sin sinopsis disponible.",
            "original": "",
            "translated": false,
            "provider": "none"
        });
    }
    let hash = hash_text(&clean);
    if let Some((text, provider)) = db_get_translation(state, media_id, &hash) {
        return json!({
            "text": text,
            "original": clean,
            "translated": provider != "original",
            "provider": provider
        });
    }
    if looks_spanish(&clean) {
        db_save_translation(state, media_id, &hash, &clean, "original");
        return json!({
            "text": clean,
            "original": clean,
            "translated": false,
            "provider": "original"
        });
    }
    match translate_auto(state, &clean).await {
        Ok((text, provider)) => {
            db_save_translation(state, media_id, &hash, &text, &provider);
            json!({
                "text": text,
                "original": clean,
                "translated": true,
                "provider": provider
            })
        }
        Err(_) => json!({
            "text": clean,
            "original": clean,
            "translated": false,
            "provider": "original"
        }),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn limpia_html_y_entidades() {
        let raw = "Un chico <i>descubre</i> un libro.<br><br>Debe volver &amp; salvar el mundo.";
        assert_eq!(
            clean_description(raw),
            "Un chico descubre un libro.\n\nDebe volver & salvar el mundo."
        );
    }

    #[test]
    fn detecta_espanol() {
        assert!(looks_spanish("Un chico que descubre un libro con sus amigos para salvar el mundo."));
        assert!(!looks_spanish("A boy who discovers a book with his friends and must save the world."));
    }

    #[test]
    fn divide_texto_largo() {
        let text = "Una frase de prueba. ".repeat(200);
        let chunks = split_text(&text, 500);
        assert!(chunks.len() > 1);
        for c in chunks {
            assert!(!c.trim().is_empty());
        }
    }
}
