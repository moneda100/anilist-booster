import { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  ChevronRight,
  Clock3,
  ListVideo,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Tv,
} from "lucide-react";
import { api, errText, toast } from "../lib/api";
import {
  formatDateLong,
  formatDay,
  formatTime,
  mediaTitle,
  coverUrl,
  formatMinutes,
} from "../lib/format";
import { formatMinutesEs, remainingMinutes } from "../lib/planning";
import type { ListEntry, ScheduleItem, Settings, Viewer } from "../lib/types";
import Countdown from "../components/Countdown";
import type { RouteName } from "../components/Sidebar";

interface InicioProps {
  viewer: Viewer | null;
  settings: Settings;
  tick: number;
  onOpenDetail: (id: number) => void;
  onOpenLogin: () => void;
  onNavigate: (route: RouteName) => void;
  onDataChanged: () => void;
}

export default function Inicio({
  viewer,
  settings,
  tick,
  onOpenDetail,
  onOpenLogin,
  onNavigate,
  onDataChanged,
}: InicioProps) {
  const [entries, setEntries] = useState<ListEntry[]>([]);
  const [schedule, setSchedule] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);

  async function load(refresh = false) {
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const [list, sched] = await Promise.all([
        api.getUserList("ANIME", refresh),
        api.getAiringSchedule(7, true, refresh).catch(() => [] as ScheduleItem[]),
      ]);
      setEntries(list);
      setSchedule(sched);
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const watching = useMemo(
    () =>
      entries
        .filter((e) => e.status === "CURRENT" || e.status === "REPEATING")
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)),
    [entries],
  );
  const planned = useMemo(() => entries.filter((e) => e.status === "PLANNING"), [entries]);
  const completed = useMemo(() => entries.filter((e) => e.status === "COMPLETED"), [entries]);
  const episodesWatched = useMemo(
    () => entries.reduce((acc, e) => acc + (e.progress || 0), 0),
    [entries],
  );
  const remainingAll = useMemo(() => {
    let total = 0;
    let known = false;
    for (const e of watching) {
      const media = e.media;
      if (!media) continue;
      const mins = remainingMinutes({
        kind: "anime",
        total: media.episodes,
        progress: e.progress,
        duration: media.duration,
      });
      if (mins != null) {
        total += mins;
        known = true;
      }
    }
    return known ? total : null;
  }, [watching]);

  const upcoming = schedule.slice(0, 6);

  async function quickPlusOne(entry: ListEntry) {
    const media = entry.media;
    if (!media) return;
    setBusyId(media.id);
    try {
      const total = media.episodes ?? 0;
      let next = (entry.progress || 0) + 1;
      if (total > 0 && next > total) next = total;
      const done = total > 0 && next >= total;
      await api.saveEntry({
        mediaId: media.id,
        progress: next,
        status: done ? "COMPLETED" : entry.status === "PLANNING" ? "CURRENT" : entry.status,
      });
      toast(`${mediaTitle(media)}: episodio ${next} registrado`, "success");
      onDataChanged();
      load(false);
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setBusyId(null);
    }
  }

  async function launch(entry: ListEntry) {
    const media = entry.media;
    if (!media) return;
    setBusyId(media.id);
    try {
      const total = media.episodes ?? 0;
      let ep = (entry.progress || 0) + 1;
      if (total > 0 && ep > total) ep = total;
      await api.launchStremio(media.id, ep);
      toast(`Abriendo Stremio: ${mediaTitle(media)} · Episodio ${ep}`, "success");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <div className="page-loading">
          <div className="spinner" />
          <p>Cargando tu panel…</p>
        </div>
      </div>
    );
  }

  if (error && entries.length === 0) {
    return (
      <div className="page">
        <div className="alert alert-error">
          <span>{error}</span>
          <button className="btn btn-sm btn-outline" onClick={() => load(false)}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page fade-in">
      <header className="page-header">
        <div>
          <span className="eyebrow">Panel principal</span>
          <h1>
            Hola, {viewer?.name || "otaku"} <Sparkles size={22} className="inline-icon" />
          </h1>
          <p className="muted">
            {watching.length > 0
              ? `Tienes ${watching.length} ${watching.length === 1 ? "anime en curso" : "animes en curso"}. ${upcoming.length > 0 ? "Estos son tus próximos estrenos." : "Hoy no hay estrenos de tu lista."}`
              : "Tu lista está tranquila. ¿Empezamos algo nuevo?"}
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-ghost" onClick={() => load(true)} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
        </div>
      </header>

      <section className="stat-grid">
        <div className="stat-card glass">
          <div className="stat-icon accent">
            <Tv size={20} />
          </div>
          <div>
            <span className="stat-value">{watching.length}</span>
            <span className="stat-label">Viendo ahora</span>
          </div>
        </div>
        <div className="stat-card glass">
          <div className="stat-icon cyan">
            <ListVideo size={20} />
          </div>
          <div>
            <span className="stat-value">{episodesWatched}</span>
            <span className="stat-label">Episodios registrados</span>
          </div>
        </div>
        <div className="stat-card glass">
          <div className="stat-icon green">
            <Clock3 size={20} />
          </div>
          <div>
            <span className="stat-value">
              {remainingAll != null && remainingAll > 0 ? formatMinutes(remainingAll) : "0 min"}
            </span>
            <span className="stat-label">Te queda por ver en curso</span>
          </div>
        </div>
        <div className="stat-card glass">
          <div className="stat-icon amber">
            <CalendarClock size={20} />
          </div>
          <div>
            <span className="stat-value">{planned.length}</span>
            <span className="stat-label">Planeados · {completed.length} completados</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h2>Continuar viendo</h2>
            <p className="muted small">Registra un episodio o ábrelo directamente en Stremio.</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => onNavigate("lista")}>
            Ver mi lista <ChevronRight size={15} />
          </button>
        </div>

        {watching.length === 0 ? (
          <div className="empty-state glass">
            <p>No tienes animes en curso ahora mismo.</p>
            <button className="btn btn-primary" onClick={() => onNavigate("descubrir")}>
              Descubrir anime
            </button>
          </div>
        ) : (
          <div className="continue-grid">
            {watching.slice(0, 6).map((entry) => {
              const m = entry.media!;
              const total = m.episodes ?? 0;
              const pct = total > 0 ? Math.min(100, (entry.progress / total) * 100) : 0;
              const mins = remainingMinutes({
                kind: "anime",
                total: m.episodes,
                progress: entry.progress,
                duration: m.duration,
              });
              const nextEpText =
                m.nextAiringEpisode && m.nextAiringEpisode.airingAt > Date.now() / 1000
                  ? `Ep. ${m.nextAiringEpisode.episode} pronto`
                  : null;
              return (
                <article key={entry.id} className="continue-card glass">
                  <button className="continue-cover" onClick={() => onOpenDetail(m.id)}>
                    {coverUrl(m) ? <img src={coverUrl(m)} alt="" /> : <span>{mediaTitle(m).slice(0, 1)}</span>}
                  </button>
                  <div className="continue-info">
                    <button className="continue-title" onClick={() => onOpenDetail(m.id)}>
                      {mediaTitle(m)}
                    </button>
                    <span className="muted small">
                      {entry.progress}
                      {total ? ` / ${total}` : ""} episodios
                      {mins != null ? ` · faltan ${formatMinutesEs(mins)}` : ""}
                    </span>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    {m.nextAiringEpisode && m.nextAiringEpisode.airingAt > Date.now() / 1000 ? (
                      <span className="next-airing-line">
                        <span className="dot-live" /> Ep. {m.nextAiringEpisode.episode} en{" "}
                        <Countdown
                          targetTsSeconds={m.nextAiringEpisode.airingAt}
                          prefix=""
                          tickMs={30000}
                        />
                      </span>
                    ) : nextEpText ? (
                      <span className="muted small">{nextEpText}</span>
                    ) : null}
                    <div className="continue-actions">
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => quickPlusOne(entry)}
                        disabled={busyId === m.id}
                      >
                        <Plus size={14} /> +1 episodio
                      </button>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => launch(entry)}
                        disabled={busyId === m.id}
                        title="Abrir el siguiente episodio en Stremio"
                      >
                        <Play size={14} /> Stremio
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-header">
          <div>
            <h2>Próximos estrenos de tu lista</h2>
            <p className="muted small">Solo animes que estás viendo o repitiendo.</p>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => onNavigate("calendario")}>
            Abrir calendario <ChevronRight size={15} />
          </button>
        </div>
        {upcoming.length === 0 ? (
          <div className="empty-state glass">
            <p>No hay episodios programados en los próximos 7 días para tu lista.</p>
          </div>
        ) : (
          <div className="upcoming-list glass">
            {upcoming.map((item) => (
              <button
                key={item.id}
                className="upcoming-row"
                onClick={() => onOpenDetail(item.mediaId)}
              >
                <div className="upcoming-time">
                  <span className="upcoming-day">{formatDay(item.airingAt)}</span>
                  <span className="upcoming-hour">{formatTime(item.airingAt)}</span>
                </div>
                {coverUrl(item.media) ? (
                  <img className="upcoming-cover" src={coverUrl(item.media)} alt="" />
                ) : (
                  <div className="upcoming-cover cover-fallback" />
                )}
                <div className="upcoming-info">
                  <span className="upcoming-title">{mediaTitle(item.media)}</span>
                  <span className="muted small">Episodio {item.episode}</span>
                </div>
                <span className="badge badge-accent">
                  <Countdown targetTsSeconds={item.airingAt} />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <p className="muted small dashboard-foot">
        {settings.stremio_auto_update
          ? "Sincronización con Stremio activada: al terminar un episodio en Stremio, tu progreso se guarda solo."
          : "La sincronización automática con Stremio está desactivada en Ajustes → Stremio."}
      </p>
    </div>
  );
}
