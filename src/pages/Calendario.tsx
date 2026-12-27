import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  CalendarPlus,
  Clock3,
  Download,
  Play,
  RefreshCw,
  Search,
  Timer,
  Trash2,
  Tv,
} from "lucide-react";
import { api, errText, toast } from "../lib/api";
import {
  coverUrl,
  dayHeader,
  dayKey,
  formatDateLong,
  formatTime,
  mediaTitle,
} from "../lib/format";
import { finishDate, formatMinutesEs, remainingMinutes } from "../lib/planning";
import type { ListEntry, ScheduleItem, Settings } from "../lib/types";
import Countdown, { useNow } from "../components/Countdown";

interface CalendarioProps {
  loggedIn: boolean;
  settings: Settings;
  tick: number;
  onOpenDetail: (id: number) => void;
  onOpenLogin: () => void;
}

interface PlanItem {
  mediaId: number;
  title: string;
  cover: string;
  remaining: number;
  kind: "anime" | "manga";
  progress: number;
  total: number;
}

function loadPlan(): number[] {
  try {
    const raw = localStorage.getItem("ab_plan_queue");
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((n) => typeof n === "number") : [];
  } catch {
    return [];
  }
}

export default function Calendario({
  loggedIn,
  settings,
  tick,
  onOpenDetail,
  onOpenLogin,
}: CalendarioProps) {
  const [days, setDays] = useState(7);
  const [onlyWatching, setOnlyWatching] = useState(loggedIn);
  const [items, setItems] = useState<ScheduleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [filterText, setFilterText] = useState("");

  const [animeEntries, setAnimeEntries] = useState<ListEntry[]>([]);
  const [mangaEntries, setMangaEntries] = useState<ListEntry[]>([]);
  const [listLoading, setListLoading] = useState(false);
  const [planKind, setPlanKind] = useState<"anime" | "manga">("anime");
  const [dailyMinutes, setDailyMinutes] = useState(() => {
    const raw = localStorage.getItem("ab_plan_daily");
    const n = raw ? Number(raw) : 120;
    return Number.isFinite(n) && n > 0 ? n : 120;
  });
  const [queue, setQueue] = useState<number[]>(() => loadPlan());
  const [planSearch, setPlanSearch] = useState("");
  const now = useNow(30000);
  const planRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!loggedIn) setOnlyWatching(false);
  }, [loggedIn]);

  async function loadSchedule(force = false) {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const res = await api.getAiringSchedule(days, onlyWatching, force);
      setItems(res);
    } catch (e) {
      setError(errText(e));
      setItems([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    loadSchedule(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, onlyWatching, tick, loggedIn]);

  useEffect(() => {
    if (!loggedIn) {
      setAnimeEntries([]);
      setMangaEntries([]);
      return;
    }
    let alive = true;
    setListLoading(true);
    Promise.all([
      api.getUserList("ANIME", false).catch(() => [] as ListEntry[]),
      api.getUserList("MANGA", false).catch(() => [] as ListEntry[]),
    ])
      .then(([a, m]) => {
        if (!alive) return;
        setAnimeEntries(a);
        setMangaEntries(m);
      })
      .finally(() => {
        if (alive) setListLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [loggedIn, tick]);

  useEffect(() => {
    try {
      localStorage.setItem("ab_plan_queue", JSON.stringify(queue));
    } catch {
      /* sin almacenamiento */
    }
  }, [queue]);

  useEffect(() => {
    try {
      localStorage.setItem("ab_plan_daily", String(dailyMinutes));
    } catch {
      /* sin almacenamiento */
    }
  }, [dailyMinutes]);

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return items;
    return items.filter((s) => mediaTitle(s.media).toLowerCase().includes(q));
  }, [items, filterText]);

  const grouped = useMemo(() => {
    const map = new Map<string, { ts: number; list: ScheduleItem[] }>();
    for (const it of filtered) {
      const key = dayKey(it.airingAt);
      if (!map.has(key)) map.set(key, { ts: it.airingAt, list: [] });
      map.get(key)!.list.push(it);
    }
    return Array.from(map.entries())
      .sort(([, a], [, b]) => a.ts - b.ts)
      .map(([key, val]) => ({
        key,
        ts: val.ts,
        list: val.list.sort((a, b) => a.airingAt - b.airingAt),
      }));
  }, [filtered]);

  const nextItem = useMemo(
    () => filtered.find((s) => s.airingAt > now / 1000) ?? null,
    [filtered, now],
  );

  async function exportIcs() {
    setExporting(true);
    try {
      const res = await api.exportAiringIcs(days);
      toast(`Calendario exportado (${res.count} eventos): ${res.path}`, "success");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setExporting(false);
    }
  }

  // ───────── Planificador ─────────

  const sourceEntries = planKind === "anime" ? animeEntries : mangaEntries;
  const watchedStatuses = new Set(["CURRENT", "REPEATING", "PAUSED", "PLANNING"]);
  const planCandidates = useMemo(() => {
    return sourceEntries
      .filter((e) => e.media && watchedStatuses.has(e.status))
      .map((e) => {
        const m = e.media!;
        const total = planKind === "manga" ? (m.chapters ?? 0) : (m.episodes ?? 0);
        return {
          mediaId: m.id,
          title: mediaTitle(m),
          cover: coverUrl(m),
          remaining: remainingMinutes({
            kind: planKind,
            total: total || null,
            progress: e.progress || 0,
            duration: m.duration,
            minutesPerChapter: settings.manga_minutes_per_chapter || 5,
          }),
          kind: planKind,
          progress: e.progress || 0,
          total,
          status: e.status,
        };
      })
      .filter((x) => x.remaining != null && x.remaining > 0) as PlanItem[];
  }, [sourceEntries, planKind, settings.manga_minutes_per_chapter]);

  const planById = useMemo(() => {
    const map = new Map<number, PlanItem>();
    for (const c of planCandidates) map.set(c.mediaId, c);
    return map;
  }, [planCandidates]);

  const queuedItems = useMemo(
    () =>
      queue
        .map((id) => planById.get(id))
        .filter((x): x is PlanItem => Boolean(x)),
    [queue, planById],
  );

  const suggested = useMemo(() => {
    const q = planSearch.trim().toLowerCase();
    const inQueue = new Set(queue);
    return planCandidates
      .filter((c) => !inQueue.has(c.mediaId))
      .filter((c) => !q || c.title.toLowerCase().includes(q))
      .sort((a, b) => a.remaining - b.remaining)
      .slice(0, 40);
  }, [planCandidates, queue, planSearch]);

  const planResults = useMemo(() => {
    const nowMs = Date.now();
    let dayOffset = 0;
    let usedToday = 0;
    return queuedItems.map((item) => {
      let remaining = item.remaining;
      while (remaining > 0) {
        const available = dailyMinutes - usedToday;
        if (available <= 0) {
          dayOffset += 1;
          usedToday = 0;
          continue;
        }
        const used = Math.min(remaining, available);
        remaining -= used;
        usedToday += used;
      }
      return {
        item,
        finish: new Date(nowMs + dayOffset * 86400000),
        finishMs: nowMs + dayOffset * 86400000,
      };
    });
  }, [queuedItems, dailyMinutes]);

  const totalPlanMinutes = useMemo(
    () => queuedItems.reduce((acc, x) => acc + x.remaining, 0),
    [queuedItems],
  );
  const overallFinish = useMemo(
    () => (totalPlanMinutes > 0 ? finishDate(Date.now(), totalPlanMinutes, dailyMinutes) : null),
    [totalPlanMinutes, dailyMinutes],
  );

  function queueAction(ids: number[], mode: "add" | "addAll" | "remove") {
    setQueue((prev) => {
      if (mode === "remove") return prev.filter((id) => !ids.includes(id));
      const next = [...prev];
      for (const id of ids) if (!next.includes(id)) next.push(id);
      return next;
    });
  }

  return (
    <div className="page fade-in calendar-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Estrenos y maratones</span>
          <h1>
            <CalendarDays size={24} className="inline-icon" /> Calendario
          </h1>
          <p className="muted">
            Próximos episodios de AniList y un planificador para calcular cuándo terminarás lo que
            tienes pendiente.
          </p>
        </div>
        <div className="header-actions">
          <button className="btn btn-outline" onClick={exportIcs} disabled={exporting || loading}>
            <Download size={15} />
            {exporting ? "Exportando…" : "Exportar .ics"}
          </button>
          <button className="btn btn-ghost" onClick={() => loadSchedule(true)} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
        </div>
      </header>

      <section className="calendar-toolbar glass">
        <div className="calendar-controls">
          <div className="segmented">
            {[7, 14, 30].map((d) => (
              <button key={d} className={days === d ? "active" : ""} onClick={() => setDays(d)}>
                {d} días
              </button>
            ))}
          </div>
          <div className="segmented">
            <button
              className={!onlyWatching ? "active" : ""}
              onClick={() => setOnlyWatching(false)}
            >
              Todos
            </button>
            <button
              className={onlyWatching ? "active" : ""}
              onClick={() => {
                if (!loggedIn) {
                  onOpenLogin();
                  return;
                }
                setOnlyWatching(true);
              }}
              title={loggedIn ? "Solo animes en curso de tu lista" : "Inicia sesión para filtrar"}
            >
              Mi lista{!loggedIn ? " 🔒" : ""}
            </button>
          </div>
        </div>
        <div className="search-input calendar-search">
          <Search size={16} />
          <input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrar estrenos por título…"
          />
        </div>
      </section>

      {nextItem && (
        <section className="next-release glass">
          <div className="next-release-cover">
            {coverUrl(nextItem.media) ? (
              <img src={coverUrl(nextItem.media)} alt="" />
            ) : (
              <span>{mediaTitle(nextItem.media).slice(0, 1)}</span>
            )}
          </div>
          <div className="next-release-info">
            <span className="eyebrow">Próximo estreno</span>
            <h2>{mediaTitle(nextItem.media)}</h2>
            <span className="muted small">
              Episodio {nextItem.episode} · {formatDateLong(nextItem.airingAt * 1000)} a las{" "}
              {formatTime(nextItem.airingAt)}
            </span>
          </div>
          <div className="next-release-count">
            <Timer size={18} />
            <Countdown targetTsSeconds={nextItem.airingAt} />
          </div>
          <button className="btn btn-outline btn-sm" onClick={() => onOpenDetail(nextItem.mediaId)}>
            Ver ficha
          </button>
        </section>
      )}

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button className="btn btn-sm btn-outline" onClick={() => loadSchedule(true)}>
            Reintentar
          </button>
        </div>
      )}

      <div className="calendar-layout">
        <div className="calendar-main">
          {loading ? (
            <div className="page-loading">
              <div className="spinner" />
              <p>Cargando calendario de estrenos…</p>
            </div>
          ) : grouped.length === 0 ? (
            <div className="empty-state glass">
              <CalendarDays size={34} />
              <p>
                {onlyWatching
                  ? "No hay estrenos programados en los próximos días para los animes en curso de tu lista."
                  : "No hay estrenos programados para este periodo."}
              </p>
            </div>
          ) : (
            grouped.map((group) => (
              <section key={group.key} className="day-group glass">
                <header className="day-header">
                  <span className="day-title">{dayHeader(group.ts)}</span>
                  <span className="muted small">{group.list.length} estrenos</span>
                </header>
                <div className="day-list">
                  {group.list.map((item) => {
                    const upcoming = item.airingAt > now / 1000;
                    return (
                      <button
                        key={item.id}
                        className="airing-row"
                        onClick={() => onOpenDetail(item.mediaId)}
                      >
                        <span className="airing-time">{formatTime(item.airingAt)}</span>
                        {coverUrl(item.media) ? (
                          <img className="airing-cover" src={coverUrl(item.media)} alt="" loading="lazy" />
                        ) : (
                          <div className="airing-cover cover-fallback" />
                        )}
                        <div className="airing-info">
                          <span className="airing-title">{mediaTitle(item.media)}</span>
                          <span className="muted small">
                            Episodio {item.episode}
                            {item.media.format ? ` · ${item.media.format}` : ""}
                          </span>
                        </div>
                        <span className={`badge ${upcoming ? "badge-accent" : "badge-soft"}`}>
                          {upcoming ? <Countdown targetTsSeconds={item.airingAt} /> : "Emitido"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        <aside className="planner-panel glass" ref={planRef}>
          <div className="panel-header">
            <h2>
              <Clock3 size={18} /> Planificador de maratón
            </h2>
          </div>
          {!loggedIn ? (
            <div className="planner-locked">
              <p className="muted small">
                Inicia sesión en AniList para calcular cuánto tardarás en terminar tus animes y
                mangas pendientes según el tiempo que les dediques cada día.
              </p>
              <button className="btn btn-primary btn-sm" onClick={onOpenLogin}>
                Iniciar sesión
              </button>
            </div>
          ) : (
          <>
            <p className="muted small">
              Elige títulos de tu lista y ajusta tu tiempo diario para saber cuándo los terminarás.
            </p>

            <label className="field">
              <span>¿Cuánto tiempo al día?</span>
              <div className="range-row">
                <input
                  type="range"
                  min={15}
                  max={480}
                  step={15}
                  value={dailyMinutes}
                  onChange={(e) => setDailyMinutes(Number(e.target.value))}
                />
                <span className="range-value">{formatMinutesEs(dailyMinutes)}</span>
              </div>
            </label>

            <div className="segmented planner-kind">
              <button
                className={planKind === "anime" ? "active" : ""}
                onClick={() => setPlanKind("anime")}
              >
                Anime · {animeEntries.length}
              </button>
              <button
                className={planKind === "manga" ? "active" : ""}
                onClick={() => setPlanKind("manga")}
              >
                Manga · {mangaEntries.length}
              </button>
            </div>

            {queuedItems.length > 0 && (
              <div className="plan-queue">
                <div className="plan-summary">
                  <span className="muted small">
                    {queuedItems.length} {queuedItems.length === 1 ? "título" : "títulos"} en cola ·{" "}
                    <strong>{formatMinutesEs(totalPlanMinutes)}</strong>
                  </span>
                  {overallFinish && (
                    <span className="plan-finish">
                      Terminarías el <strong>{formatDateLong(overallFinish.getTime())}</strong>
                    </span>
                  )}
                </div>
                <ol className="plan-list">
                  {planResults.map(({ item, finish }, idx) => (
                    <li key={item.mediaId} className="plan-item">
                      <span className="plan-num">{idx + 1}</span>
                      {item.cover ? (
                        <img src={item.cover} alt="" className="plan-cover" />
                      ) : (
                        <div className="plan-cover cover-fallback" />
                      )}
                      <div className="plan-info">
                        <button
                          className="plan-title"
                          onClick={() => onOpenDetail(item.mediaId)}
                          title={item.title}
                        >
                          {item.title}
                        </button>
                        <span className="muted tiny">
                          {formatMinutesEs(item.remaining)} restantes
                          {item.total > 0
                            ? ` · ${item.progress}/${item.total} ${item.kind === "manga" ? "caps." : "eps."}`
                            : ""}
                        </span>
                        <span className="plan-date">
                          Fin estimado: <strong>{formatDateLong(finish.getTime())}</strong>
                        </span>
                      </div>
                      <div className="plan-actions">
                        <button
                          className="icon-btn"
                          title="Ver ficha"
                          onClick={() => onOpenDetail(item.mediaId)}
                        >
                          <Play size={14} />
                        </button>
                        <button
                          className="icon-btn"
                          title="Quitar de la cola"
                          onClick={() => queueAction([item.mediaId], "remove")}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
                <button className="btn btn-ghost btn-sm btn-block" onClick={() => setQueue([])}>
                  Vaciar cola
                </button>
              </div>
            )}

            <div className="plan-add">
              <div className="plan-add-header">
                <span className="muted small">Añadir a la cola</span>
                <div className="search-input search-input-sm">
                  <Search size={14} />
                  <input
                    value={planSearch}
                    onChange={(e) => setPlanSearch(e.target.value)}
                    placeholder="Buscar en mi lista…"
                  />
                </div>
              </div>
              {listLoading ? (
                <p className="muted small">Cargando tu lista…</p>
              ) : suggested.length === 0 ? (
                <p className="muted small">
                  {planCandidates.length === 0
                    ? `No tienes ${planKind === "anime" ? "animes" : "mangas"} pendientes con episodios/capítulos conocidos.`
                    : "Todo lo pendiente ya está en la cola."}
                </p>
              ) : (
                <>
                  {suggested.length > 1 && (
                    <button
                      className="btn btn-outline btn-sm btn-block"
                      onClick={() => queueAction(suggested.map((x) => x.mediaId), "addAll")}
                    >
                      <CalendarPlus size={14} /> Añadir los {suggested.length} mostrados
                    </button>
                  )}
                  <ul className="plan-suggest-list">
                    {suggested.map((item) => (
                      <li key={item.mediaId} className="plan-suggest-item">
                        {item.cover ? (
                          <img src={item.cover} alt="" className="plan-cover" />
                        ) : (
                          <div className="plan-cover cover-fallback" />
                        )}
                        <div className="plan-info">
                          <span className="plan-title" title={item.title}>
                            {item.title}
                          </span>
                          <span className="muted tiny">{formatMinutesEs(item.remaining)} restantes</span>
                        </div>
                        <button
                          className="btn btn-outline btn-xs"
                          onClick={() => queueAction([item.mediaId], "add")}
                        >
                          <CalendarPlus size={13} /> Añadir
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </>
          )}
        </aside>
      </div>
    </div>
  );
}
