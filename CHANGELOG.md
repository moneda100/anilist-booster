# Changelog

Todos los cambios notables de **AniList Booster** se documentan en este archivo.

El formato está basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el proyecto usa [Versionado Semántico](https://semver.org/lang/es/).

## [2.0.0] - 2026-12-27

### Añadido
- Reescritura completa en **Rust + Tauri 2 + React 19 + TypeScript** para Windows 10/11 (WebView2).
- **Inicio**: panel principal con resumen, tarjetas *Continuar viendo*, botón rápido `+1 episodio`, lanzamiento directo en Stremio y próximos estrenos de tu lista.
- **Mi Lista**: gestión de Anime y Manga con filtros por estado, búsqueda, ordenación, paginación y modal de edición completa.
- **Ficha de detalle**: portada, banner, relaciones, recomendaciones, favoritos, enlaces oficiales, calculadora de tiempo y mapeo manual de IMDb.
- **Sinopsis traducidas automáticamente** al español (Google con respaldo MyMemory) cacheadas en SQLite por hash `SHA-256`.
- **Descubrir**: exploración sin necesidad de iniciar sesión, con filtros por género, formato, estado, temporada/año y ordenación.
- **Perfil**: estadísticas de anime y manga, distribución de notas y favoritos navegables.
- **Calendario y Planificador de maratón**: estrenos (7/14/30 días), filtro *Todos / Mi lista*, exportación `.ics` y cola persistente para anime/manga.
- **Integración con Stremio Desktop**: addon HTTP local (`127.0.0.1:47821–47840`), catálogos *Viendo* y *Planeados*, mapeo AniList ↔ IMDb (`Fribb/anime-lists` + manual), sincronización de eventos `player`/`library`, sesión activa por lanzamiento y registro de actividad.
- **9 temas** con efecto cristal (*glassmorphism*), desenfoque regulable, fondo ambiental, barra de título personalizada y bandeja del sistema.
- **Notificaciones nativas de Windows** para próximos episodios y estrenos.
- Almacenamiento seguro del token en **Windows Credential Manager** con migración automática desde `anilist_token.json`.
- Documentación técnica (`docs/ARQUITECTURA.md`) y galería de capturas reales en `README.md`.

### Corregido
- Regla `lib/` en `.gitignore` acotada a `/lib/` para incluir `src/lib/` (`api.ts`, `format.ts`, `planning.ts`, `types.ts`) en el control de versiones.
- Reglas de GitHub Linguist en `.gitattributes` para reflejar el stack real (TypeScript, Rust, CSS, HTML) excluyendo `legacy/`, `docs/` y `releases/`.

### Cambiado
- La versión original en Python/Tkinter (`v1.0.0`) se movió a `legacy/` como referencia histórica y su release (`exe`) se conserva intacto.

## [1.0.0] - 2026-03-26

### Añadido
- Primera versión de escritorio desarrollada en **Python + Tkinter** con búsqueda en AniList, gestión básica de lista, tendencias, perfil y ejecutable PyInstaller (`main.exe`).
