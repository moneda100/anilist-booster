import { useEffect, useState } from "react";
import {
  Bell,
  BellRing,
  BookOpen,
  Brush,
  Check,
  Database,
  Eye,
  FolderOpen,
  Info,
  Languages,
  LogIn,
  LogOut,
  MonitorCog,
  Palette,
  RefreshCw,
  Sparkles,
  Trash2,
  UserRound,
} from "lucide-react";
import { api, errText, toast } from "../lib/api";
import { THEMES } from "../themes";
import type { Settings, StremioStatus, Viewer } from "../lib/types";

interface AjustesProps {
  settings: Settings;
  viewer: Viewer | null;
  loggedIn: boolean;
  tick: number;
  onSettingChange: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  onViewerUpdated: (viewer: Viewer) => void;
}

export default function Ajustes({
  settings,
  viewer,
  loggedIn,
  tick,
  onSettingChange,
  onOpenLogin,
  onLogout,
  onViewerUpdated,
}: AjustesProps) {
  const [info, setInfo] = useState<{ version: string; data_dir: string } | null>(null);
  const [stremio, setStremio] = useState<StremioStatus | null>(null);
  const [clientId, setClientId] = useState(settings.client_id || "");
  const [testing, setTesting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [updatingMap, setUpdatingMap] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);

  useEffect(() => {
    api.getAppInfo().then(setInfo).catch(() => {});
  }, []);

  useEffect(() => {
    api.getStremioStatus().then(setStremio).catch(() => {});
  }, [tick]);

  useEffect(() => {
    if ((settings.client_id || "") !== clientId) setClientId(settings.client_id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.client_id]);

  async function saveClientId() {
    try {
      await api.saveSetting("client_id", clientId.trim());
      onSettingChange("client_id", clientId.trim());
      toast("Client ID guardado", "success");
    } catch (e) {
      toast(errText(e), "error");
    }
  }

  async function testNotification() {
    setTesting(true);
    try {
      await api.testNotification();
      toast("Notificación de prueba enviada", "success");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setTesting(false);
    }
  }

  async function clearCache() {
    setClearing(true);
    try {
      await api.clearCache();
      toast("Caché local vaciado. Los datos se volverán a descargar de AniList.", "success");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setClearing(false);
    }
  }

  async function updateMapping() {
    setUpdatingMap(true);
    try {
      const res = await api.refreshMapping();
      toast(`Mapeo actualizado: ${res.count.toLocaleString("es-ES")} títulos`, "success");
      const st = await api.getStremioStatus();
      setStremio(st);
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setUpdatingMap(false);
    }
  }

  async function refreshViewer() {
    setProfileBusy(true);
    try {
      const v = await api.getViewer(true);
      onViewerUpdated(v);
      toast("Perfil actualizado", "success");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setProfileBusy(false);
    }
  }

  const currentTheme = THEMES.find((t) => t.id === settings.theme) ?? THEMES[0];

  return (
    <div className="page fade-in settings-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Personalización</span>
          <h1>
            <MonitorCog size={24} className="inline-icon" /> Ajustes
          </h1>
          <p className="muted">
            Temas, efectos de cristal, notificaciones, lectura y datos de la aplicación.
          </p>
        </div>
      </header>

      <section className="panel glass">
        <div className="panel-header">
          <h2>
            <Palette size={18} /> Tema de la interfaz
          </h2>
          <span className="badge badge-soft">{currentTheme.name}</span>
        </div>
        <div className="theme-grid">
          {THEMES.map((theme) => {
            const active = settings.theme === theme.id;
            return (
              <button
                key={theme.id}
                className={`theme-card ${active ? "active" : ""}`}
                onClick={() => onSettingChange("theme", theme.id)}
                title={theme.description}
              >
                <div
                  className="theme-preview"
                  style={{
                    background: `linear-gradient(135deg, ${theme.swatch[0]} 0%, ${theme.swatch[0]} 45%, ${theme.swatch[1]} 100%)`,
                  }}
                >
                  <span
                    className="theme-dot"
                    style={{ background: theme.swatch[1] }}
                  />
                  <span
                    className="theme-dot"
                    style={{ background: theme.swatch[2] }}
                  />
                  <span
                    className="theme-card-glass"
                    style={{
                      background: theme.dark
                        ? "rgba(255,255,255,0.16)"
                        : "rgba(255,255,255,0.6)",
                      borderColor: theme.dark
                        ? "rgba(255,255,255,0.28)"
                        : "rgba(255,255,255,0.9)",
                    }}
                  />
                </div>
                <div className="theme-card-body">
                  <span className="theme-name">
                    {theme.name}
                    {active && <Check size={14} />}
                  </span>
                  <span className="theme-desc">{theme.description}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <div className="settings-columns">
        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <Sparkles size={18} /> Efectos visuales
            </h2>
          </div>

          <label className="toggle-row">
            <div>
              <strong>Efecto cristal (glassmorphism)</strong>
              <span className="muted small">
                Paneles translúcidos con desenfoque del fondo.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.glass_enabled}
              onChange={(e) => onSettingChange("glass_enabled", e.target.checked)}
            />
          </label>

          <label className="field">
            <span>Intensidad del desenfoque: {settings.glass_blur} px</span>
            <div className="range-row">
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={settings.glass_blur}
                disabled={!settings.glass_enabled}
                onChange={(e) => onSettingChange("glass_blur", Number(e.target.value))}
              />
              <span className="range-value">{settings.glass_blur} px</span>
            </div>
          </label>

          <label className="toggle-row">
            <div>
              <strong>Arte de fondo ambiental</strong>
              <span className="muted small">
                Muestra un fondo desenfocado con el banner del anime que estás viendo.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.background_art}
              onChange={(e) => onSettingChange("background_art", e.target.checked)}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Animaciones y transiciones</strong>
              <span className="muted small">
                Desactívalas si prefieres una interfaz más sobria o usas menos recursos.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.animations}
              onChange={(e) => onSettingChange("animations", e.target.checked)}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Sinopsis traducidas automáticamente</strong>
              <span className="muted small">
                Traduce al español las sinopsis en inglés sin configurar claves. Se guardan en caché.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.synopsis_auto_translate !== false}
              onChange={(e) => onSettingChange("synopsis_auto_translate", e.target.checked)}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Cerrar la ventana a la bandeja del sistema</strong>
              <span className="muted small">
                La app sigue en segundo plano para escuchar los eventos de Stremio y avisarte de
                estrenos. Usa «Salir» en el menú de la bandeja para cerrarla del todo.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.close_to_tray}
              onChange={(e) => onSettingChange("close_to_tray", e.target.checked)}
            />
          </label>
        </section>

        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <Bell size={18} /> Notificaciones de escritorio
            </h2>
          </div>

          <label className="toggle-row">
            <div>
              <strong>Avisar de próximos episodios</strong>
              <span className="muted small">
                Notificaciones nativas de Windows para los animes en curso de tu lista.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.notifications_enabled}
              onChange={(e) => onSettingChange("notifications_enabled", e.target.checked)}
            />
          </label>

          <label className="field">
            <span>Avisar con antelación: {settings.notify_before_minutes} min</span>
            <div className="range-row">
              <input
                type="range"
                min={0}
                max={120}
                step={5}
                value={settings.notify_before_minutes}
                disabled={!settings.notifications_enabled}
                onChange={(e) =>
                  onSettingChange("notify_before_minutes", Number(e.target.value))
                }
              />
              <span className="range-value">{settings.notify_before_minutes} min</span>
            </div>
            <small className="field-hint">
              También se envía un aviso cuando el episodio ya está disponible.
            </small>
          </label>

          <div className="btn-row">
            <button className="btn btn-outline" onClick={testNotification} disabled={testing}>
              <BellRing size={15} /> {testing ? "Enviando…" : "Probar notificación"}
            </button>
          </div>

          <hr className="sep" />

          <h3 className="sub-heading">
            <BookOpen size={15} /> Lectura de manga
          </h3>
          <label className="field">
            <span>Minutos estimados por capítulo de manga: {settings.manga_minutes_per_chapter ?? 5} min</span>
            <div className="range-row">
              <input
                type="range"
                min={1}
                max={20}
                step={1}
                value={settings.manga_minutes_per_chapter ?? 5}
                onChange={(e) =>
                  onSettingChange("manga_minutes_per_chapter", Number(e.target.value))
                }
              />
              <span className="range-value">{settings.manga_minutes_per_chapter ?? 5} min</span>
            </div>
            <small className="field-hint">
              Se usa para calcular el tiempo restante de tus mangas en las fichas y el planificador.
            </small>
          </label>
        </section>

        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <UserRound size={18} /> Cuenta de AniList
            </h2>
          </div>
          {loggedIn && viewer ? (
            <>
              <div className="account-row">
                {viewer.avatar?.large || viewer.avatar?.medium ? (
                  <img className="avatar avatar-lg" src={viewer.avatar.large || viewer.avatar.medium || ""} alt="" />
                ) : (
                  <span className="avatar avatar-lg avatar-fallback">{viewer.name?.charAt(0) || "U"}</span>
                )}
                <div>
                  <strong>{viewer.name}</strong>
                  <span className="muted small">Conectado · ID {viewer.id}</span>
                </div>
              </div>
              <div className="btn-row">
                <button className="btn btn-outline btn-sm" onClick={refreshViewer} disabled={profileBusy}>
                  <RefreshCw size={14} className={profileBusy ? "spin" : ""} />
                  {profileBusy ? "Actualizando…" : "Actualizar perfil"}
                </button>
                <button className="btn btn-ghost btn-sm danger-text" onClick={onLogout}>
                  <LogOut size={14} /> Cerrar sesión
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="muted small">
                No has iniciado sesión. Conecta tu cuenta para ver tu lista, recibir avisos y
                sincronizar tu progreso desde Stremio.
              </p>
              <button className="btn btn-primary" onClick={onOpenLogin}>
                <LogIn size={15} /> Iniciar sesión
              </button>
            </>
          )}

          <hr className="sep" />

          <h3 className="sub-heading">
            <Languages size={15} /> Client ID de tu aplicación de AniList
          </h3>
          <p className="muted small">
            Necesario para autorizar la app en el navegador. Créalo en AniList → Ajustes →
            Desarrollador con la URL de redirección{" "}
            <code>https://anilist.co/api/v2/oauth/pin</code>.
          </p>
          <div className="client-id-row">
            <input
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="Ej.: 12345"
              inputMode="numeric"
            />
            <button className="btn btn-outline btn-sm" onClick={saveClientId}>
              Guardar
            </button>
          </div>
        </section>

        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <Database size={18} /> Datos y mantenimiento
            </h2>
          </div>

          <div className="kv-list">
            <div>
              <span className="muted small">Versión de la app</span>
              <strong>{info?.version ?? "—"}</strong>
            </div>
            <div>
              <span className="muted small">Carpeta de datos</span>
              <code className="path-code">{info?.data_dir ?? "—"}</code>
            </div>
            <div>
              <span className="muted small">Mapeo de Stremio</span>
              <strong>
                {stremio ? `${stremio.mapping.count.toLocaleString("es-ES")} títulos` : "—"}
              </strong>
            </div>
          </div>

          <div className="btn-row wrap">
            <button className="btn btn-outline btn-sm" onClick={() => api.openDataFolder()}>
              <FolderOpen size={14} /> Abrir carpeta de datos
            </button>
            <button className="btn btn-outline btn-sm" onClick={updateMapping} disabled={updatingMap}>
              <RefreshCw size={14} className={updatingMap ? "spin" : ""} />
              {updatingMap ? "Actualizando…" : "Actualizar mapeo de Stremio"}
            </button>
            <button className="btn btn-outline btn-sm danger-text" onClick={clearCache} disabled={clearing}>
              <Trash2 size={14} /> {clearing ? "Vaciando…" : "Vaciar caché"}
            </button>
          </div>
          <p className="muted tiny">
            Vaciar la caché no borra tu sesión, tus ajustes, tus traducciones guardadas ni tus
            mapeos manuales: solo obliga a volver a descargar datos de AniList.
          </p>
        </section>
      </div>

      <section className="panel glass about-panel">
        <div className="about-row">
          <div className="about-mark">
            <Sparkles size={22} />
          </div>
          <div>
            <h3>AniList Booster 2.0 · Rust + React</h3>
            <p className="muted small">
              Gestor de anime y manga para Windows con integración local de Stremio. Los datos de tu
              cuenta se obtienen de la API pública de AniList y se guardan en tu equipo. Esta
              aplicación no incluye ni aloja fuentes de vídeo: usa los complementos que ya tengas
              instalados en Stremio.
            </p>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => api.openUrl("https://anilist.co")}
          >
            <Eye size={14} /> anilist.co
          </button>
        </div>
      </section>
    </div>
  );
}
