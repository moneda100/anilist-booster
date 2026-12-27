# AniList Booster 2.0

Aplicación de escritorio para **Windows 10/11** que gestiona tus listas de **anime y manga** de [AniList](https://anilist.co) y sincroniza tu progreso automáticamente con **Stremio Desktop**.

Reescrita desde cero en **Rust + Tauri 2 + React 19 + TypeScript**, con interfaz completamente en español, 9 temas con efecto cristal (*glassmorphism*), sinopsis traducidas automáticamente, calendario de estrenos exportable a `.ics`, planificador de maratones y notificaciones nativas de Windows.

> [!NOTE]
> La versión original en Python/Tkinter se conserva en [`legacy/`](legacy/) (junto con su captura clásica en [`ejemplo visual.png`](ejemplo%20visual.png)) únicamente como referencia histórica.

---

## 📸 Capturas de pantalla

### Panel principal (Inicio) y Mi Lista
| Inicio (tema Neón) | Mi Lista (Anime / Manga) |
| --- | --- |
| ![Inicio](docs/screenshots/01-inicio.png) | ![Mi Lista](docs/screenshots/02-mi-lista.png) |

### Calendario + Planificador y Descubrir
| Calendario de estrenos y planificador | Descubrir tendencias y filtros |
| --- | --- |
| ![Calendario](docs/screenshots/03-calendario.png) | ![Descubrir](docs/screenshots/04-descubrir.png) |

### Ficha de detalle y Perfil con estadísticas
| Detalle con sinopsis traducida automáticamente | Perfil y estadísticas de anime/manga |
| --- | --- |
| ![Detalle](docs/screenshots/05-detalle.png) | ![Perfil](docs/screenshots/06-perfil.png) |

### Integración con Stremio y Ajustes
| Addon local de Stremio y mapeo AniList ↔ IMDb | Ajustes, temas y efectos visuales |
| --- | --- |
| ![Stremio](docs/screenshots/07-stremio.png) | ![Ajustes](docs/screenshots/08-ajustes.png) |

### Temas de la interfaz (Aurora y Cristal Claro)
| Tema Aurora | Tema Cristal Claro |
| --- | --- |
| ![Tema Aurora](docs/screenshots/09-tema-aurora.png) | ![Tema Cristal Claro](docs/screenshots/10-tema-claro.png) |

---

## ⬇️ Descarga / Binarios compilados

Los binarios finales de la versión **2.0.0** están copiados en la carpeta [`releases/`](releases/) del proyecto:

| Archivo | Tamaño | Uso |
| --- | ---: | --- |
| [`releases/AniList Booster_2.0.0_x64-setup.exe`](releases/AniList%20Booster_2.0.0_x64-setup.exe) | **4.02 MB** | Instalador NSIS para Windows (x64, en español). |
| [`releases/anilist-booster.exe`](releases/anilist-booster.exe) | **14.77 MB** | Ejecutable portable compilado en modo `release`. |

---

## ✨ Todas las funcionalidades

### Tu cuenta de AniList
- **Inicio (Panel principal)**:
  - Resumen en tarjetas: animes en curso (*Viendo / Repitiendo*), episodios registrados, tiempo pendiente estimado, planeados y completados.
  - Sección **Continuar viendo** (hasta 6 tarjetas recientes) con barra de progreso, tiempo restante, cuenta atrás del próximo episodio en emisión, botón rápido **+1 episodio** (marca *Viendo* o *Completado* automáticamente) y botón directo **Stremio**.
  - Lista de **próximos estrenos de tu lista** para los próximos 7 días y estado en vivo de la sincronización automática.
- **Mi Lista**:
  - Cambio rápido entre **Anime** y **Manga**.
  - Filtros por estado con contador en vivo: *Todos, Viendo, Completado, Pausado, Abandonado, Planeado* y *Repitiendo*.
  - Búsqueda instantánea por título (romaji, inglés o nativo), ordenación (*Actualizado recientemente, Próximo estreno, Mayor progreso, Mejor nota, Título A–Z*) y paginación de 48 títulos por página.
- **Edición completa de entradas (Modal)**:
  - Estado, nota `0–100` con equivalencia visual, controles `−/+` de episodios/capítulos con cálculo de tiempo restante, tomos leídos (manga), repeticiones, fechas de inicio y finalización, notas personales, opción de **entrada privada** en AniList y eliminación con doble confirmación.
- **Ficha de detalle**:
  - Portada, banner y arte de fondo ambiental desenfocado, título y subtítulo, **favoritos** (`♥`), métricas (nota media, formato, estado, episodios/capítulos, duración, temporada/año, tomos), géneros, etiquetas (sin *spoilers*), estudio, origen, popularidad y enlaces oficiales.
  - **Relaciones** (precuela, secuela, origen, adaptaciones) y **recomendaciones** navegables con un clic.
  - Próximo episodio con **cuenta atrás en vivo** y calculadora individual de tiempo de visionado/lectura con fecha estimada de finalización.
  - Selector de episodio, botón **Ver en Stremio** y formulario de **mapeo manual AniList ↔ IMDb** integrado en la propia ficha.
- **Sinopsis traducidas automáticamente al español**:
  - Limpieza automática de HTML y entidades, detección heurística si la sinopsis ya está en español, división de textos largos y traducción sin claves vía **Google** con respaldo automático en **MyMemory**.
  - Caché local en SQLite por hash `SHA-256`, botón para alternar entre **Ver traducción / Ver original** y opción para desactivarla en Ajustes.
- **Descubrir (funciona sin iniciar sesión)**:
  - Cambio entre **Anime** y **Manga** y franja superior de destacados en tendencia con banners.
  - Búsqueda con retardo inteligente (*debounce* de 450 ms).
  - Filtros desplegables: **18 géneros** en español (anime), **formato** (*TV, Serie corta, Película, OVA, ONA, Especial* / *Manga, Novela ligera, One-shot*), **estado** (*En emisión, Finalizado, Próximamente*), **ordenación** (*En tendencia, Más populares, Mejor puntuados, Más favoritos, Más recientes, Título A–Z*) y navegador de **temporada/año** con acceso directo a *Temporada actual*.
  - Chips de filtros activos eliminables individualmente y paginación.
- **Perfil y estadísticas**:
  - Cabecera con avatar, banner, ID de usuario y formato de puntuación de AniList.
  - Estadísticas de **anime**: total en lista, episodios vistos, tiempo total (en días/horas), nota media, géneros favoritos por minutos, formatos, estados y **gráfico de distribución de notas**.
  - Estadísticas de **manga** (panel desplegable/ocultable): mangas en lista, capítulos leídos, tomos leídos, nota media y géneros favoritos.
  - Pestañas de **favoritos** de Anime y Manga con acceso directo a cada ficha.
- **Calendario y Planificador de maratón**:
  - Próximos estrenos de AniList para **7, 14 o 30 días**, filtro **Todos / Mi lista**, búsqueda por título, tarjeta destacada del próximo estreno con cuenta atrás en vivo y agrupación por día.
  - **Exportación a `.ics`** (guarda `anilist-booster-estrenos.ics` en tu carpeta *Descargas* para importarlo en Google Calendar, Outlook, etc.).
  - **Planificador de maratón** integrado para Anime y Manga: cola persistente, selector de tiempo diario (`15–480 min`), buscador sobre tu lista, botón *Añadir todos los mostrados*, fecha estimada de fin por título y fecha global de finalización. Ajuste de **minutos por capítulo de manga** (`1–20 min`) en Ajustes.

### Apariencia y experiencia de escritorio
- **9 temas**: *Cristal Nocturno, Aurora, Sakura, Océano Profundo, Brasa, Neón, Bosque Esmeralda, Ámbar Cálido* y *Cristal Claro* (modo claro).
- **Efecto cristal (*glassmorphism*)** con desenfoque regulable (`0–40 px`), **arte de fondo ambiental** con el banner del título actual y opción para desactivar animaciones y transiciones.
- **Barra de título personalizada** sin marco con indicador en vivo del estado de Stremio (*Stremio conectado / inactivo*) y controles de ventana.
- **Bandeja del sistema** (*system tray*): cerrar la ventana puede ocultarla en la bandeja para seguir escuchando a Stremio y enviando avisos de estrenos (configurable en Ajustes).

### Notificaciones nativas de Windows
- Comprobación en segundo plano cada 60 segundos para los animes en curso (*Viendo* / *Repitiendo*).
- Aviso previo configurable (**0–120 min** de antelación, 30 min por defecto) y aviso cuando el episodio ya está disponible (ventana de 3 h), sin notificaciones duplicadas.
- Botón **Probar notificación** en Ajustes.

### Integración con Stremio Desktop
- **Addon local HTTP** (`http://127.0.0.1:47821/manifest.json`, puertos `47821–47840`) instalable desde *Complementos → Añadir complemento* o con el botón **Instalar addon**.
- **Catálogos** *AniList · Viendo* y *AniList · Planeados* directamente dentro de Stremio.
- **Mapeo AniList ↔ IMDb** descargado automáticamente de `Fribb/anime-lists` (~8 000 títulos y alias), búsqueda de respaldo en enlaces externos de AniList y soporte de **mapeos manuales** (`ID de AniList` + `tt…` + tipo serie/película).
- **Sincronización automática de progreso**:
  - Eventos `player`: al pausar o terminar un episodio superando el **umbral configurable** (`50–99 %`, `85 %` por defecto), actualiza AniList, cambiando a *Viendo* y a *Completado* al llegar al último episodio (ambas opciones configurables).
  - Eventos `library`: si marcas episodios o una serie completa como vistos (`action=watched`) desde la biblioteca de Stremio, también se sincronizan con AniList.
  - Deduplicación local para no sobrescribir episodios ya sincronizados.
- **Lanzamiento directo («Ver en Stremio»)**: abre el *deep link* `stremio:///detail/series/tt…/tt…:1:ep` o `stremio:///detail/movie/tt…` y guarda una **sesión activa durante 6 horas** para asociar los eventos correctamente aunque haya desfases de temporada o mapeos ambiguos.
- **Registro de actividad** en vivo (últimos 60 eventos recibidos) y notificaciones *toast* al sincronizar.

> [!WARNING]
> AniList Booster **no incluye ni aloja fuentes de streaming**. Stremio reproduce usando los complementos que tú tengas instalados. Para sincronizar, AniList Booster debe estar abierto (puede permanecer en la bandeja del sistema) y Stremio debe emitir eventos `player`/`library`.

---

## 📦 Peso completo del proyecto y por qué ocupa tanto el build

Aunque la aplicación final es **muy ligera** (instalador de **4.02 MB** y ejecutable de **14.77 MB**), la carpeta completa de compilación de Cargo (`D:\cargo-target\anilist-booster`) ocupa **9.67 GB** (11 376 archivos). Por esta razón, y para no llenar el disco `C:`, el caché de compilación se mantiene fuera del repositorio y en [`releases/`](releases/) solo se copiaron los ejecutables finales (**18.79 MB**).

| Carpeta / Archivo | Tamaño | Notas |
| --- | ---: | --- |
| `releases/AniList Booster_2.0.0_x64-setup.exe` | **4.02 MB** | Instalador NSIS de producción. |
| `releases/anilist-booster.exe` | **14.77 MB** | Ejecutable portable de producción. |
| `src/` + `src-tauri/` + `legacy/` | **1.77 MB** | Código fuente completo (React, Rust, iconos y versión Python). |
| `dist/` | **0.39 MB** | Build estático del frontend (Vite). |
| `node_modules/` | **114.80 MB** | Dependencias npm (ignoradas en git). |
| `.venv/` + `build/` | **74.49 MB** | Restos del entorno virtual Python (45.21 MB) y PyInstaller legacy (29.28 MB). |
| `D:\cargo-target\anilist-booster\release\` | **1.58 GB** | Artefactos intermedios del build optimizado (`release/build`). |
| `D:\cargo-target\anilist-booster\debug\` | **8.09 GB** | Artefactos de desarrollo: `build/` (**5.76 GB**), `incremental/` (**964.8 MB**), `anilist_booster_lib.lib` (**921 MB**), `.rlib` (**362 MB**) y símbolos `.pdb` (**257 MB**). |

### ¿Por qué el `target` de Rust/Tauri pesa ~9.67 GB?
1. **Dependencias nativas grandes compiladas desde código fuente**: `windows` (216 MB), `windows-sys` (158 MB), `tauri` (140 MB), `tauri-utils` (131 MB), `tauri-macros` (111 MB), `webview2-com-sys` (94 MB), `rustls`, `tokio`, `reqwest` y SQLite embebido en C (`libsqlite3-sys` con `bundled`).
2. **Tres formatos de librería por defecto**: Tauri define `crate-type = ["staticlib", "cdylib", "rlib"]` en `src-tauri/Cargo.toml`, generando `.lib` (~921 MB), `.rlib` (~362 MB) y `.dll` (~2.3 MB) en modo `debug`.
3. **Símbolos de depuración y caché incremental**: el perfil `debug` almacena archivos `.pdb` completos (~257 MB) y caché incremental (~965 MB) para recompilar más rápido.
4. **Acumulación de compilaciones previas**: `debug/build/anilist-booster/` acumula **3.40 GB** de hashes de compilaciones sucesivas.
5. **Doble perfil (`debug` + `release`)**: ambos se conservan simultáneamente en el mismo directorio `CARGO_TARGET_DIR`.

Para limpiar el caché de desarrollo más adelante (sin tocar el código ni `releases/`), puedes borrar `D:\cargo-target\anilist-booster\debug\` (~8.1 GB) o ejecutar `cargo clean` dentro de `src-tauri/`.

---

## 🧱 Tecnología

| Capa | Tecnología |
| --- | --- |
| Escritorio | Tauri 2 (Rust), bandeja del sistema, notificaciones nativas (`notify-rust`), WebView2 |
| Backend | Rust: `reqwest`, `tokio`, `serde_json`, `rusqlite` (SQLite WAL), `axum` + `tower-http`, `keyring`, `chrono`, `sha2`, `open`, `urlencoding`, `dirs` |
| Frontend | React 19 + TypeScript 5.8 + Vite 6, CSS con variables por tema, iconos `lucide-react` |
| Datos | SQLite local (`%APPDATA%\com.anilistbooster.desktop\anilist_booster.db`) |
| Credenciales | Administrador de credenciales de Windows (con respaldo local y migración desde `anilist_token.json`) |

---

## 🚀 Desarrollo y compilación

Requisitos: **Node.js 20+**, **Rust estable (MSVC)**, *Visual Studio Build Tools* (C++) y **WebView2** (incluido en Windows 10/11).

```powershell
# 1. Instalar dependencias del frontend
npm install

# 2. Ejecutar en desarrollo
npx tauri dev

# 3. Compilar ejecutable e instalador NSIS (opcional: dirigir caché a otro disco)
$env:CARGO_TARGET_DIR = "D:\cargo-target\anilist-booster"
npx tauri build
```

Comandos útiles:

```powershell
npm run build       # Verifica TypeScript y compila el frontend en dist/
cd src-tauri
cargo check         # Comprobación rápida de compilación Rust
cargo test          # Pruebas unitarias de planning.rs y translation.rs
```

---

## 🔑 Iniciar sesión en AniList

AniList Booster utiliza **tu propia aplicación de AniList** (flujo OAuth implícito con token):

1. Entra en **AniList → Ajustes → Desarrollador** y crea una aplicación con la URL de redirección:
   ```
   https://anilist.co/api/v2/oauth/pin
   ```
2. Copia su **Client ID** y pégalo en el modal de inicio de sesión o en **Ajustes → Cuenta**.
3. Pulsa **Abrir autorización en el navegador**, autoriza y copia el token que te muestra AniList.
4. Pega el token en la app. Se almacena en el **Administrador de credenciales de Windows**.

> También se migra automáticamente el token del antiguo `anilist_token.json` de la versión Python si se encuentra junto al ejecutable o en el directorio de trabajo. Puedes usar **Descubrir** y configurar temas/ajustes **sin iniciar sesión**.

---

## 📺 Configurar Stremio

1. Abre **AniList Booster** y ve a la sección **Stremio**.
2. Copia la URL del addon local (`http://127.0.0.1:47821/manifest.json`) o pulsa **Instalar addon**.
3. En Stremio Desktop ve a **Complementos → Añadir complemento** y pégala si no se abrió automáticamente.
4. Espera a que termine la descarga inicial del mapeo de `Fribb/anime-lists` (unos 8 000 títulos; puedes actualizarlo manualmente cuando quieras).
5. Lanza cualquier anime con **Ver en Stremio** (o ábrelo directamente si su ID de IMDb está mapeado).
6. Al superar el umbral configurado (85 % por defecto), el progreso se actualizará en AniList y verás el evento en el registro de actividad.

---

## 🔒 Datos y privacidad

- Todos tus datos (caché, ajustes, traducciones, mapeos, notificaciones enviadas e historial de eventos) se guardan **en local** en `%APPDATA%\com.anilistbooster.desktop\`.
- Las consultas a AniList van directamente a `graphql.anilist.co` con tu token.
- Para traducir sinopsis se envía únicamente el texto original de la sinopsis a `clients5.google.com` (o `api.mymemory.translated.net` como respaldo) y el resultado se almacena en caché local.
- El mapeo de Stremio se descarga de `raw.githubusercontent.com/Fribb/anime-lists`.
- El addon local solo escucha en `127.0.0.1` (no accesible desde la red local ni Internet).

---

## 📁 Estructura del repositorio

```text
├─ docs/
│  ├─ ARQUITECTURA.md    Documentación técnica, IPC, SQLite y desglose de peso
│  └─ screenshots/       Capturas reales de la interfaz 2.0
├─ releases/             Ejecutable portable (.exe) e instalador NSIS listo para usar
├─ src/                  Frontend React 19 + TypeScript
│  ├─ components/        Sidebar, TitleBar, MediaCard, EditEntryModal, LoginModal, Countdown, Toaster
│  ├─ pages/             Inicio, MiLista, Calendario, Descubrir, Detalle, Perfil, Stremio, Ajustes, AuthGate
│  ├─ lib/               api.ts, types.ts, format.ts, planning.ts
│  ├─ themes.ts          Definición de los 9 temas
│  └─ styles.css         Sistema de diseño (variables, cristal, responsive)
├─ src-tauri/            Backend Rust + configuración Tauri 2
│  ├─ src/               state, anilist, translation, planning, mapping, addon, notifications, commands, lib, main
│  ├─ capabilities/      Permisos de ventana
│  ├─ icons/             Iconos de aplicación
│  └─ tauri.conf.json    Configuración de app e instalador NSIS en español
├─ legacy/               Aplicación original en Python/Tkinter (referencia)
├─ ejemplo visual.png    Captura histórica de la versión Python
└─ LICENSE
```

Para más detalles técnicos (diagrama de arquitectura, comandos IPC, esquema SQLite y guía de compilación), consulta [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).

---

## ⚠️ Limitaciones conocidas

- Solo **Windows 10/11** (requiere WebView2).
- La sincronización con Stremio depende de que el reproductor emita eventos `player` o `library`; con reproductores externos que no los envían, puedes usar el botón **+1 episodio**.
- Si un anime comparte ID de IMDb entre varias temporadas o la numeración difiere, usa el **mapeo manual** o lánzalo con **Ver en Stremio** para fijar la sesión activa.
- Las traducciones automáticas dependen de servicios públicos sin clave; si fallan o alcanzan un límite temporal, se muestra el texto original de AniList y se reintenta al volver a abrir la ficha.

---

## 📄 Licencia

MIT — consulta [`LICENSE`](LICENSE).
