import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Database,
  Download,
  ExternalLink,
  Info,
  Play,
  RefreshCw,
  Server,
  Settings2,
  Wifi,
} from "lucide-react";
import { api, errText, toast } from "../lib/api";
import { formatTime, relativeTime } from "../lib/format";
import type { Settings, StremioStatus } from "../lib/types";

interface StremioProps {
  settings: Settings;
  tick: number;
  onSettingChange: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  onOpenLogin?: () => void;
}

function ResultIcon({ result }: { result?: string | null }) {
  if (!result) return <Info size={15} />;
  if (result.startsWith("Sincronizado")) return <CheckCircle2 size={15} className="text-success" />;
  if (result.startsWith("Ya") || result.startsWith("Episodio ya")) return <Info size={15} className="text-muted" />;
  if (result.includes("No se pudo") || result.startsWith("Error") || result.startsWith("Sin")) {
    return <AlertTriangle size={15} className="text-warn" />;
  }
  return <Info size={15} />;
}

export default function Stremio({ settings, tick, onSettingChange }: StremioProps) {
  const [status, setStatus] = useState<StremioStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingMap, setUpdatingMap] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualAnilist, setManualAnilist] = useState("");
  const [manualImdb, setManualImdb] = useState("");
  const [manualType, setManualType] = useState("series");
  const [manualBusy, setManualBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await api.getStremioStatus();
      setStatus(s);
      setError("");
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 4000);
    return () => window.clearInterval(id);
  }, [load, tick]);

  async function updateMapping() {
    setUpdatingMap(true);
    try {
      const res = await api.refreshMapping();
      toast(`Mapeo actualizado: ${res.count.toLocaleString("es-ES")} títulos de AniList enlazados`, "success");
      await load();
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setUpdatingMap(false);
    }
  }

  async function copyUrl() {
    if (!status) return;
    try {
      await navigator.clipboard.writeText(status.addon_url);
      setCopied(true);
      toast("URL del addon copiada al portapapeles", "success");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast("No se pudo copiar. Selecciona la URL manualmente.", "error");
    }
  }

  async function addManual() {
    const anilistId = parseInt(manualAnilist.trim(), 10);
    const imdb = manualImdb.trim().toLowerCase();
    if (!Number.isFinite(anilistId) || anilistId <= 0) {
      toast("Escribe un ID de AniList válido (el número de la URL de AniList).", "error");
      return;
    }
    if (!/^tt\d{7,}$/.test(imdb)) {
      toast("El ID de IMDb debe tener el formato tt1234567.", "error");
      return;
    }
    setManualBusy(true);
    try {
      await api.setManualMapping(anilistId, imdb, manualType);
      toast("Mapeo manual guardado", "success");
      setManualImdb("");
      setManualAnilist("");
      setManualOpen(false);
      await load();
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setManualBusy(false);
    }
  }

  const activity = status?.activity ?? [];
  const threshold = settings.stremio_threshold ?? 85;
  const updatedLabel = useMemo(() => {
    const ts = status?.mapping.updated_at;
    return ts ? relativeTime(ts) : "Nunca";
  }, [status?.mapping.updated_at]);

  if (loading) {
    return (
      <div className="page">
        <div className="page-loading">
          <div className="spinner" />
          <p>Comprobando integración con Stremio…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page fade-in stremio-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Integración local</span>
          <h1>
            <Clapperboard size={24} className="inline-icon" /> Stremio
          </h1>
          <p className="muted">
            Conecta Stremio Desktop con AniList Booster para guardar automáticamente el progreso de
            los episodios que ves y acceder a tu lista desde Stremio.
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-ghost" onClick={load}>
            <RefreshCw size={15} /> Actualizar estado
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
        </div>
      )}

      <div className="stremio-grid">
        <section className="panel glass stremio-status-panel">
          <div className="panel-header">
            <h2>
              <Server size={18} /> Addon local
            </h2>
            <span className={`badge ${status?.running ? "badge-success" : "badge-danger"}`}>
              <span className={`status-dot ${status?.running ? "on" : ""}`} />
              {status?.running ? "En ejecución" : "Detenido"}
            </span>
          </div>

          <div className="addon-url-box">
            <code className="addon-url">{status?.addon_url || "—"}</code>
            <button className="btn btn-outline btn-sm" onClick={copyUrl} title="Copiar URL del addon">
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <p className="muted small">
            Puerto local <strong>{status?.port}</strong>. El addon solo escucha en{" "}
            <code>127.0.0.1</code> y funciona mientras AniList Booster esté abierto (puedes
            minimizarlo a la bandeja). No incluye fuentes de streaming: usa tus propios addons de
            Stremio.
          </p>

          {status?.active_launch && status.active_launch.expires_at > Date.now() / 1000 && (
            <div className="active-launch-box">
              <span className="badge badge-accent">
                <Play size={12} /> Sesión activa
              </span>
              <div>
                <strong>{status.active_launch.title}</strong>
                <span className="muted tiny">
                  {" "}
                  · IMDb {status.active_launch.imdb_id}
                </span>
              </div>
              <span className="muted tiny">
                Los eventos del reproductor para este título se asociarán a este anime hasta{" "}
                {formatTime(status.active_launch.expires_at)}.
              </span>
            </div>
          )}
        </section>

        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <Download size={18} /> Instalar en Stremio
            </h2>
          </div>
          <ol className="steps-list">
            <li>
              <span className="step-num">1</span>
              <div>
                <strong>Abre Stremio Desktop</strong>
                <p className="muted small">
                  Pulsa «Instalar addon» para abrir Stremio directamente o copia la URL y pégala en
                  Stremio.
                </p>
                <div className="btn-row">
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => status && api.openUrl(status.addon_url)}
                    disabled={!status?.running}
                  >
                    <ExternalLink size={14} /> Instalar addon
                  </button>
                </div>
              </div>
            </li>
            <li>
              <span className="step-num">2</span>
              <div>
                <strong>Añádelo desde Complementos</strong>
                <p className="muted small">
                  En Stremio: <em>Complementos → Añadir complemento</em> → pega la URL{" "}
                  <code>http://127.0.0.1:{status?.port}/manifest.json</code> → Instalar.
                </p>
              </div>
            </li>
            <li>
              <span className="step-num">3</span>
              <div>
                <strong>Reproduce desde AniList Booster</strong>
                <p className="muted small">
                  Usa el botón «Ver en Stremio» en la ficha de un anime o en Inicio. Al superar el{" "}
                  <strong>{threshold} %</strong> del episodio, el progreso se guardará en tu lista de
                  AniList.
                </p>
              </div>
            </li>
          </ol>
          <div className="tip-box">
            <Info size={15} />
            <span>
              Stremio debe estar reproduciendo con el reproductor interno o el que use el addon para
              emitir eventos. Si abres un anime fuera de la app, también funciona siempre que su ID
              de IMDb esté en el mapeo y el episodio se corresponda con el de AniList.
            </span>
          </div>
        </section>

        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <Settings2 size={18} /> Sincronización
            </h2>
          </div>

          <label className="toggle-row">
            <div>
              <strong>Guardar progreso automáticamente</strong>
              <span className="muted small">
                Al superar el umbral al pausar o terminar un episodio en Stremio, actualiza AniList.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.stremio_auto_update}
              onChange={(e) => onSettingChange("stremio_auto_update", e.target.checked)}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Marcar como «Viendo»</strong>
              <span className="muted small">
                Pasa a «Viendo» los animes planeados, pausados o abandonados al reproducir un episodio.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.stremio_mark_watching}
              onChange={(e) => onSettingChange("stremio_mark_watching", e.target.checked)}
            />
          </label>

          <label className="toggle-row">
            <div>
              <strong>Marcar como «Completado»</strong>
              <span className="muted small">
                Marca el anime como completado al ver el último episodio.
              </span>
            </div>
            <input
              type="checkbox"
              className="switch"
              checked={settings.stremio_mark_completed}
              onChange={(e) => onSettingChange("stremio_mark_completed", e.target.checked)}
            />
          </label>

          <label className="field">
            <span>Umbral de visionado para guardar: {threshold} %</span>
            <div className="range-row">
              <input
                type="range"
                min={50}
                max={99}
                step={1}
                value={threshold}
                onChange={(e) => onSettingChange("stremio_threshold", Number(e.target.value))}
              />
              <span className="range-value">{threshold} %</span>
            </div>
            <small className="field-hint">
              Recomendado: 85 %. Los eventos por debajo del umbral solo se muestran en el registro de
              actividad.
            </small>
          </label>
        </section>

        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <Database size={18} /> Mapeo AniList ↔ IMDb
            </h2>
            <span className="badge badge-soft">{status?.mapping.count.toLocaleString("es-ES")} títulos</span>
          </div>
          <p className="muted small">
            Para asociar un episodio de Stremio con un anime de AniList se usa el ID de IMDb del
            título. El mapeo se descarga del proyecto público Fribb/anime-lists y se guarda en tu
            equipo.
          </p>
          <div className="mapping-meta">
            <span className="muted small">Última actualización: {updatedLabel}</span>
          </div>
          <div className="btn-row">
            <button className="btn btn-primary" onClick={updateMapping} disabled={updatingMap}>
              <RefreshCw size={15} className={updatingMap ? "spin" : ""} />
              {updatingMap ? "Descargando mapeo…" : "Actualizar mapeo"}
            </button>
            <button className="btn btn-ghost" onClick={() => setManualOpen((v) => !v)}>
              {manualOpen ? "Cerrar mapeo manual" : "Añadir mapeo manual"}
            </button>
          </div>

          {manualOpen && (
            <div className="manual-map-form">
              <p className="muted small">
                ¿Un anime no se sincroniza? Busca su ID de AniList (número en anilist.co/anime/ID) y
                su ID de IMDb (tt… en imdb.com) y enlázalos manualmente.
              </p>
              <div className="form-row">
                <label className="field">
                  <span>ID de AniList</span>
                  <input
                    value={manualAnilist}
                    onChange={(e) => setManualAnilist(e.target.value.replace(/[^\d]/g, ""))}
                    placeholder="Ej.: 21"
                    inputMode="numeric"
                  />
                </label>
                <label className="field">
                  <span>ID de IMDb</span>
                  <input
                    value={manualImdb}
                    onChange={(e) => setManualImdb(e.target.value)}
                    placeholder="tt1234567"
                  />
                </label>
                <label className="field">
                  <span>Tipo en Stremio</span>
                  <select value={manualType} onChange={(e) => setManualType(e.target.value)}>
                    <option value="series">Serie</option>
                    <option value="movie">Película</option>
                  </select>
                </label>
              </div>
              <button className="btn btn-primary btn-sm" onClick={addManual} disabled={manualBusy}>
                <Check size={14} /> {manualBusy ? "Guardando…" : "Guardar mapeo"}
              </button>
            </div>
          )}
        </section>
      </div>

      <section className="panel glass activity-panel">
        <div className="panel-header">
          <h2>
            <Activity size={18} /> Actividad reciente del reproductor
          </h2>
          <span className="muted small">{activity.length} eventos</span>
        </div>
        {activity.length === 0 ? (
          <div className="empty-inline">
            <Wifi size={26} />
            <p className="muted">
              Todavía no se ha recibido ningún evento de Stremio. Instala el addon, reproduce un
              episodio con el reproductor de Stremio y aquí aparecerá el resultado.
            </p>
          </div>
        ) : (
          <div className="activity-list">
            {activity.map((ev) => (
              <div key={ev.id} className="activity-row">
                <div className="activity-icon">
                  <ResultIcon result={ev.result} />
                </div>
                <div className="activity-main">
                  <div className="activity-title-line">
                    <strong>{ev.title || "(sin título asociado)"}</strong>
                    {ev.episode != null && <span className="badge badge-soft">Ep. {ev.episode}</span>}
                    {ev.progress != null && ev.progress > 0 && (
                      <span className="badge badge-soft">{Math.round(ev.progress * 100)} %</span>
                    )}
                    {ev.action && <span className="badge badge-soft">{ev.action}</span>}
                  </div>
                  <span className="muted small">{ev.result || "Evento recibido"}</span>
                  <span className="muted tiny">
                    {ev.imdb_id ? `IMDb ${ev.imdb_id}` : ""}
                    {ev.created_at ? ` · ${relativeTime(ev.created_at)}` : ""}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
