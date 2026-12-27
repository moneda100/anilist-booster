# Arquitectura y documentación técnica — AniList Booster 2.0

Documentación técnica del proyecto **AniList Booster 2.0**, reescrito desde cero en **Rust + Tauri 2 + React 19 + TypeScript**.

---

## 1. Visión general

```mermaid
flowchart LR
  UI["Frontend React 19 + TS<br/>(WebView2)"] -->|invoke / events| IPC["Tauri 2 IPC<br/>(commands.rs)"]
  IPC --> AL["anilist.rs<br/>GraphQL + Caché + Rate limit"]
  IPC --> TR["translation.rs<br/>Google / MyMemory + Caché"]
  IPC --> MP["mapping.rs<br/>AniList ↔ IMDb + Sync"]
  IPC --> ST["state.rs<br/>SQLite WAL + Keyring"]
  ADDON["addon.rs<br/>Axum HTTP 127.0.0.1:47821"] --> MP
  ADDON --> AL
  STREMIO["Stremio Desktop"] <--> ADDON
  NOTIF["notifications.rs<br/>Task cada 60 s"] --> AL
  NOTIF --> WIN["Notificaciones nativas<br/>de Windows"]
```

---

## 2. Módulos del backend (`src-tauri/src/`)

| Archivo | Responsabilidad |
| --- | --- |
| `main.rs` | Punto de entrada del binario de Windows. |
| `lib.rs` | Arranque de Tauri, bandeja del sistema (`tray-icon`), manejo de cierre a la bandeja, inicio del servidor del addon, tarea de notificaciones y descarga inicial del mapeo AniList ↔ IMDb. |
| `state.rs` | Inicialización de SQLite en modo `WAL`, ajustes por defecto, lectura/escritura del token en **Windows Credential Manager** (`keyring`) con respaldo en `token_fallback.txt` y migración automática de `anilist_token.json`. |
| `anilist.rs` | Cliente GraphQL para `graphql.anilist.co`, caché persistente con TTL y control de tasa de peticiones. |
| `translation.rs` | Limpieza de etiquetas y entidades HTML, detección heurística de español, división en fragmentos y traducción automática (`clients5.google.com` → respaldo `api.mymemory.translated.net`) cacheada por hash `SHA-256`. Incluye pruebas unitarias. |
| `planning.rs` | Cálculos puros de tiempo restante (anime/manga), fechas estimadas de finalización y formateo en español. Incluye pruebas unitarias. |
| `mapping.rs` | Descarga e indexación del mapeo `Fribb/anime-lists` (AniList ↔ IMDb/TMDB), mapeos manuales, resolución de IMDb desde enlaces externos de AniList, lanzamiento de Stremio por *deep link* con sesión activa (6 h), y procesamiento de eventos `player` y `library`. |
| `addon.rs` | Servidor HTTP local (`axum` + CORS permisivo) en `127.0.0.1` probando puertos `47821–47840`. Expone `manifest.json`, `catalog`, `player` y `library`. |
| `notifications.rs` | Tarea en segundo plano que revisa cada 60 s (refrescando la lista como máximo cada 15 min) los estrenos de animes en curso y envía avisos previos y de emisión evitando duplicados. |
| `commands.rs` | Comandos IPC expuestos al frontend, apertura segura de enlaces (`http`/`https`/`stremio`), acciones de ventana, limpieza de caché y exportación de estrenos a formato `.ics` en la carpeta Descargas. |

---

## 3. Comandos IPC expuestos (`invoke_handler`)

- **Sesión y perfil**: `get_session`, `login`, `logout`, `get_viewer`
- **Listas y búsqueda**: `get_user_list`, `search_media`, `get_media_details`, `save_entry`, `delete_entry`, `toggle_favourite`
- **Calendario**: `get_airing_schedule`, `export_airing_ics`
- **Ajustes y sistema**: `get_settings`, `save_setting`, `open_url`, `open_data_folder`, `window_action`, `clear_cache`, `test_notification`, `get_app_info`
- **Stremio y mapeo**: `get_stremio_status`, `refresh_mapping`, `get_mapping_for_media`, `set_manual_mapping`, `launch_stremio`

Eventos emitidos del backend al frontend:
- `stremio-progress`: notifica en tiempo real el resultado de sincronizar un episodio desde Stremio para mostrar *toasts* y refrescar las vistas.

---

## 4. Base de datos SQLite local

Ubicación en Windows: `%APPDATA%\com.anilistbooster.desktop\anilist_booster.db` (modo `WAL` + `synchronous = NORMAL`).

| Tabla | Uso |
| --- | --- |
| `cache` | Respuestas GraphQL cacheadas con `updated_at` y `expires_at`. Se limpia desde *Ajustes → Vaciar caché*. |
| `settings` | Preferencias de la aplicación en JSON (tema, desenfoque, notificaciones, umbral de Stremio, minutos por capítulo de manga, `client_id`, etc.). |
| `translations` | Sinopsis traducidas indexadas por `media_id` y `source_hash` (`SHA-256`). |
| `mapping` | Tabla principal `anilist_id → imdb_id, tmdb_id, stremio_type, title`. |
| `mapping_imdb` | Índice inverso `imdb_id ↔ anilist_id` (soporta alias y temporadas compartidas). |
| `stremio_events` | Historial de eventos recibidos de Stremio (acción, progreso, duración y resultado). |
| `stremio_synced` | Registro de episodios ya sincronizados para evitar escrituras duplicadas. |
| `notified` | Registro de notificaciones enviadas (`pre` / `release`) por anime y episodio. |

---

## 5. Integración con Stremio Desktop

1. **Manifest** (`GET /manifest.json`): declara los recursos `catalog`, `player` y `library` para `series` y `movie` con prefijo `tt`.
2. **Catálogos** (`GET /catalog/series/anilist_watching.json` y `anilist_planning.json`): devuelve las portadas y fondos de tus animes mapeados en AniList.
3. **Eventos `player`**: al recibir `stop` o eventos que superan el umbral configurable (por defecto 85 %), resuelve el anime objetivo:
   - Prioridad 1: **sesión activa** lanzada desde *Ver en Stremio* (dura 6 h y permite ajustar desfases de episodio entre Stremio y AniList).
   - Prioridad 2: búsqueda en `mapping_imdb`; si varios títulos comparten IMDb, elige el que esté en estado `CURRENT` o `REPEATING`.
4. **Eventos `library`**: procesa `action=watched`; si incluye `videoId` sincroniza ese episodio, y si no lo incluye completa el título si AniList conoce el total de episodios.
5. **Privacidad de red**: el servidor local escucha únicamente en `127.0.0.1` y nunca incluye fuentes de streaming.

---

## 6. Desglose de peso del proyecto y del build

### Artefactos finales vs. caché de compilación

El binario final de producción es muy ligero, pero el directorio de compilación de Cargo (`D:\cargo-target\anilist-booster`) alcanza **9.67 GB** (11 376 archivos):

| Ubicación | Tamaño | Descripción |
| --- | ---: | --- |
| `releases/AniList Booster_2.0.0_x64-setup.exe` | **4.02 MB** | Instalador NSIS final para Windows (x64, en español). |
| `releases/anilist-booster.exe` | **14.77 MB** | Ejecutable portable de producción (compilación `release`). |
| `src/` + `src-tauri/` + `legacy/` | **1.77 MB** | Código fuente (frontend, backend Rust, iconos y versión Python legacy). |
| `dist/` | **0.39 MB** | Build estático del frontend (Vite). |
| `node_modules/` | **114.80 MB** | Dependencias npm de desarrollo y compilación (no incluidas en git). |
| `.venv/` + `build/` | **74.49 MB** | Entorno virtual Python (45.21 MB) y build PyInstaller legacy (29.28 MB). |
| `D:\cargo-target\anilist-booster\release\` | **1.58 GB** | Caché de compilación optimizada (`release/build` 1.59 GB, sin incrementales). |
| `D:\cargo-target\anilist-booster\debug\` | **8.09 GB** | Caché de desarrollo (incluye `build/` 5.76 GB, `incremental/` 964.8 MB, `anilist_booster_lib.lib` 921 MB, `.rlib` 362 MB y `.pdb` 257 MB). |

### ¿Por qué el `target` de Cargo ocupa casi 10 GB?

1. **Dependencias nativas grandes compiladas desde cero**: Rust compila de forma estática `windows` (216 MB), `windows-sys` (158 MB), `tauri` (140 MB), `tauri-utils` (131 MB), `tauri-macros` (111 MB), `webview2-com-sys` (94 MB), `rustls`, `tokio`, `reqwest` y el motor C de SQLite (`libsqlite3-sys` con la feature `bundled`).
2. **Múltiples `crate-type` en Tauri**: `src-tauri/Cargo.toml` define `["staticlib", "cdylib", "rlib"]`, por lo que en modo `debug` se generan en paralelo `.lib` (~921 MB), `.rlib` (~362 MB) y `.dll` (~2.3 MB).
3. **Símbolos de depuración (`.pdb`) y caché incremental**: el perfil `debug` guarda símbolos completos (`anilist_booster.pdb` + `anilist_booster_lib.pdb` ≈ 257 MB) y artefactos incrementales (~965 MB) para acelerar recompilaciones.
4. **Múltiples hashes de recompilación en `debug/build/anilist-booster`**: las sucesivas compilaciones con cambios de código o features acumularon **3.4 GB** dentro de `debug/build/anilist-booster/`.
5. **Perfil `debug` + `release` coexistiendo**: ambos perfiles se almacenan por separado dentro de `CARGO_TARGET_DIR`.

### Recomendaciones de espacio

- Por el espacio disponible en `C:` (~10 GB libres), el caché completo permanece en `D:\cargo-target\anilist-booster\` y **solo** los ejecutables finales (`releases/`, **18.79 MB**) se copiaron dentro del proyecto.
- Si necesitas liberar espacio en `D:`, puedes ejecutar `cargo clean` dentro de `src-tauri/` (o borrar únicamente `D:\cargo-target\anilist-booster\debug\` para recuperar **~8.1 GB** conservando el build `release`).
- Para volver a compilar apuntando a `D:` en PowerShell:
  ```powershell
  $env:CARGO_TARGET_DIR = "D:\cargo-target\anilist-booster"
  npx tauri build
  ```
