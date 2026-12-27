import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarClock,
  Check,
  Clock3,
  ExternalLink,
  Heart,
  Languages,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Star,
  Tag,
} from "lucide-react";
import { api, errText, toast } from "../lib/api";
import {
  averageScoreText,
  coverUrl,
  formatDateLong,
  formatDay,
  formatLabel,
  formatTime,
  fuzzyDateText,
  mediaStatusLabel,
  mediaSubtitle,
  mediaTitle,
  seasonLabel,
  sourceLabel,
  stripAnilistUrl,
} from "../lib/format";
import { finishDate, formatMinutesEs, remainingItems, remainingMinutes } from "../lib/planning";
import type {
  ListEntry,
  MappingInfo,
  MediaDetailsResponse,
  Settings,
} from "../lib/types";
import Countdown from "../components/Countdown";
import EditEntryModal from "../components/EditEntryModal";

interface DetalleProps {
  mediaId: number;
  loggedIn: boolean;
  settings: Settings;
  tick: number;
  onBack: () => void;
  onOpenDetail: (id: number) => void;
  onOpenLogin: () => void;
  onDataChanged: () => void;
  onBackdrop?: (url: string) => void;
}

export default function Detalle({
  mediaId,
  loggedIn,
  settings,
  tick,
  onBack,
  onOpenDetail,
  onOpenLogin,
  onDataChanged,
  onBackdrop,
}: DetalleProps) {
  const [data, setData] = useState<MediaDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [entry, setEntry] = useState<ListEntry | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [mapping, setMapping] = useState<MappingInfo | null>(null);
  const [dailyMinutes, setDailyMinutes] = useState(120);
  const [stremioEpisode, setStremioEpisode] = useState(1);
  const [launching, setLaunching] = useState(false);
  const [favBusy, setFavBusy] = useState(false);
  const [manualImdb, setManualImdb] = useState("");
  const [manualType, setManualType] = useState("series");
  const [mappingBusy, setMappingBusy] = useState(false);
  const [reload, setReload] = useState(0);

  async function load(force = false) {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const res = await api.getMediaDetails(mediaId, force);
      setData(res);
      const ent = res.media.mediaListEntry ?? null;
      setEntry(ent);
      const total = res.media.episodes ?? 0;
      let ep = (ent?.progress ?? 0) + 1;
      if (res.media.format === "MOVIE") ep = 1;
      if (total > 0 && ep > total) ep = total;
      setStremioEpisode(Math.max(1, ep));
      const map = await api.getMappingForMedia(mediaId).catch(() => null);
      setMapping(map);
      if (map?.mapped && map.stremio_type) setManualType(map.stremio_type);
      if (onBackdrop) {
        onBackdrop(res.media.bannerImage || coverUrl(res.media, "detail"));
      }
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    setData(null);
    setShowOriginal(false);
    setError("");
    load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaId]);

  useEffect(() => {
    if (tick > 0 && data) load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  useEffect(() => {
    if (reload > 0) load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  const media = data?.media;
  const synopsis = data?.synopsis;
  const kind: "anime" | "manga" = media?.type === "MANGA" ? "manga" : "anime";
  const total = kind === "manga" ? media?.chapters : media?.episodes;
  const progress = entry?.progress ?? 0;

  const planner = useMemo(() => {
    if (!media) {
      return { remainingItems: null as number | null, minutesLeft: null as number | null, finish: null as Date | null };
    }
    const rem = remainingItems(total, progress);
    const mins = remainingMinutes({
      kind,
      total,
      progress,
      duration: media.duration,
      minutesPerChapter: settings.manga_minutes_per_chapter || 5,
    });
    const fin = finishDate(Date.now(), mins, dailyMinutes);
    return { remainingItems: rem, minutesLeft: mins, finish: fin };
  }, [media, total, progress, kind, dailyMinutes, settings.manga_minutes_per_chapter]);

  async function toggleFavourite() {
    if (!media) return;
    if (!loggedIn) {
      onOpenLogin();
      return;
    }
    setFavBusy(true);
    try {
      await api.toggleFavourite(media.id, media.type === "MANGA" ? "MANGA" : "ANIME");
      const nowFav = !media.isFavourite;
      setData((prev) =>
        prev ? { ...prev, media: { ...prev.media, isFavourite: nowFav } } : prev,
      );
      toast(nowFav ? "Añadido a favoritos" : "Quitado de favoritos", "success");
      onDataChanged();
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setFavBusy(false);
    }
  }

  async function launchStremio() {
    if (!media) return;
    setLaunching(true);
    try {
      const ep = media.format === "MOVIE" ? 1 : Math.max(1, stremioEpisode);
      await api.launchStremio(media.id, ep);
      toast(`Abriendo Stremio · ${mediaTitle(media)} · Episodio ${ep}`, "success");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setLaunching(false);
    }
  }

  async function saveManualMapping() {
    if (!media) return;
    const imdb = manualImdb.trim().toLowerCase();
    if (!/^tt\d{7,}$/.test(imdb)) {
      toast("El ID de IMDb debe tener el formato tt1234567", "error");
      return;
    }
    setMappingBusy(true);
    try {
      await api.setManualMapping(media.id, imdb, manualType, mediaTitle(media));
      const map = await api.getMappingForMedia(media.id);
      setMapping(map);
      setManualImdb("");
      toast("Mapeo de Stremio guardado", "success");
    } catch (e) {
      toast(errText(e), "error");
    } finally {
      setMappingBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="page">
        <div className="page-loading">
          <div className="spinner" />
          <p>Cargando ficha y sinopsis en español…</p>
        </div>
      </div>
    );
  }

  if (!media || !synopsis) {
    return (
      <div className="page">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> Volver
        </button>
        <div className="alert alert-error" style={{ marginTop: 16 }}>
          <span>{error || "No se pudo cargar la ficha."}</span>
          <button className="btn btn-sm btn-outline" onClick={() => load(true)}>
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const banner = media.bannerImage || coverUrl(media, "detail");
  const title = mediaTitle(media);
  const subtitle = mediaSubtitle(media);
  const nextAir = media.nextAiringEpisode;
  const synopsisText = showOriginal ? synopsis.original : synopsis.text;
  const paragraphs = synopsisText.split(/\n+/).filter((p) => p.trim().length > 0);
  const relations = media.relations?.edges?.filter((e) => e.node) ?? [];
  const recommendations =
    media.recommendations?.nodes?.filter((n) => n.mediaRecommendation) ?? [];
  const nonSpoilerTags = (media.tags ?? []).filter((t) => !t.isMediaSpoiler).slice(0, 16);
  const studios = media.studios?.nodes ?? [];
  const anilistUrl =
    media.siteUrl || `https://anilist.co/${media.type === "MANGA" ? "manga" : "anime"}/${media.id}`;

  return (
    <div className="page detail-page fade-in">
      <div className="detail-topbar">
        <button className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} /> Volver
        </button>
        <div className="header-actions">
          <button className="btn btn-ghost" onClick={() => load(true)} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            {refreshing ? "Actualizando…" : "Actualizar"}
          </button>
          <button className="btn btn-outline" onClick={() => api.openUrl(anilistUrl)}>
            <ExternalLink size={15} /> Ver en AniList
          </button>
        </div>
      </div>

      <section className="detail-hero glass">
        {banner && (
          <div
            className="detail-banner"
            style={{ backgroundImage: `url("${banner.replace(/"/g, "%22")}")` }}
          />
        )}
        <div className="detail-hero-content">
          <div className="detail-cover">
            {coverUrl(media, "detail") ? (
              <img src={coverUrl(media, "detail")} alt={title} />
            ) : (
              <div className="cover-fallback">
                <span>{title.slice(0, 1)}</span>
              </div>
            )}
          </div>
          <div className="detail-main">
            <div className="detail-title-row">
              <div>
                <h1>{title}</h1>
                {subtitle && <p className="detail-subtitle">{subtitle}</p>}
              </div>
              <button
                className={`icon-btn fav-btn ${media.isFavourite ? "active" : ""}`}
                onClick={toggleFavourite}
                disabled={favBusy}
                title={media.isFavourite ? "Quitar de favoritos" : "Añadir a favoritos"}
                aria-label="Favorito"
              >
                <Heart size={18} fill={media.isFavourite ? "currentColor" : "none"} />
              </button>
            </div>

            <div className="meta-chips">
              {media.averageScore ? (
                <span className="meta-chip gold">
                  <Star size={13} /> {averageScoreText(media.averageScore)}
                </span>
              ) : null}
              <span className="meta-chip">{formatLabel(media.format)}</span>
              <span className={`meta-chip ${media.status === "RELEASING" ? "live" : ""}`}>
                {mediaStatusLabel(media.status)}
              </span>
              {total ? (
                <span className="meta-chip">
                  {total} {kind === "manga" ? "capítulos" : "episodios"}
                </span>
              ) : null}
              {media.duration ? <span className="meta-chip">{media.duration} min/ep</span> : null}
              {media.season && media.seasonYear ? (
                <span className="meta-chip">
                  {seasonLabel(media.season)} {media.seasonYear}
                </span>
              ) : media.seasonYear ? (
                <span className="meta-chip">{media.seasonYear}</span>
              ) : null}
              {media.volumes ? <span className="meta-chip">{media.volumes} tomos</span> : null}
            </div>

            {(media.genres?.length ?? 0) > 0 && (
              <div className="genre-row">
                {media.genres!.map((g) => (
                  <span key={g} className="badge badge-soft">
                    {g}
                  </span>
                ))}
              </div>
            )}

            <div className="detail-actions">
              {loggedIn ? (
                <button className="btn btn-primary" onClick={() => setEditOpen(true)}>
                  <Pencil size={15} />
                  {entry ? "Editar mi entrada" : "Añadir a mi lista"}
                </button>
              ) : (
                <button className="btn btn-primary" onClick={onOpenLogin}>
                  Iniciar sesión para seguir
                </button>
              )}
              <div className="stremio-launch">
                <label className="episode-input" title="Episodio que se abrirá en Stremio">
                  <span>Ep.</span>
                  <input
                    type="number"
                    min={1}
                    max={total ?? undefined}
                    value={stremioEpisode}
                    disabled={media.format === "MOVIE"}
                    onChange={(e) => setStremioEpisode(Math.max(1, Number(e.target.value) || 1))}
                  />
                </label>
                <button className="btn btn-stremio" onClick={launchStremio} disabled={launching}>
                  <Play size={15} fill="currentColor" />
                  {launching ? "Abriendo…" : "Ver en Stremio"}
                </button>
              </div>
            </div>
            {loggedIn && (
              <p className="muted tiny">
                Al reproducir en Stremio y superar el {settings.stremio_threshold || 85} % del episodio, tu
                progreso se guardará automáticamente en AniList.
              </p>
            )}
          </div>
        </div>
      </section>

      <div className="detail-grid">
        <div className="detail-col-main">
          <section className="panel glass">
            <div className="panel-header">
              <h2>
                <Languages size={18} /> Sinopsis
              </h2>
              <div className="panel-header-actions">
                {synopsis.translated && (
                  <span className="badge badge-success" title={`Proveedor: ${synopsis.provider}`}>
                    <Check size={12} /> Traducida automáticamente
                  </span>
                )}
                {synopsis.translated && synopsis.original && (
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setShowOriginal((v) => !v)}
                  >
                    {showOriginal ? "Ver traducción" : "Ver original"}
                  </button>
                )}
              </div>
            </div>
            <div className="synopsis-text">
              {paragraphs.length > 0 ? (
                paragraphs.map((p, i) => <p key={i}>{p}</p>)
              ) : (
                <p className="muted">Sin sinopsis disponible.</p>
              )}
            </div>
            {!synopsis.translated && synopsis.original && synopsis.provider === "original" && (
              <p className="muted tiny">
                No se pudo traducir automáticamente en este momento; se muestra el texto original de
                AniList. Vuelve a abrir la ficha para reintentar.
              </p>
            )}
          </section>

          {relations.length > 0 && (
            <section className="panel glass">
              <div className="panel-header">
                <h2>Relaciones</h2>
              </div>
              <div className="mini-grid">
                {relations.map((edge, idx) => {
                  const node = edge.node!;
                  return (
                    <button
                      key={`${node.id}-${idx}`}
                      className="mini-card"
                      onClick={() => onOpenDetail(node.id)}
                    >
                      <div className="mini-cover">
                        {node.coverImage?.medium ? (
                          <img src={node.coverImage.medium} alt="" loading="lazy" />
                        ) : (
                          <span>{mediaTitle(node).slice(0, 1)}</span>
                        )}
                      </div>
                      <div className="mini-info">
                        <span className="mini-relation">{edge.relationType?.replace(/_/g, " ")}</span>
                        <span className="mini-title">{mediaTitle(node)}</span>
                        <span className="muted tiny">{formatLabel(node.format)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {recommendations.length > 0 && (
            <section className="panel glass">
              <div className="panel-header">
                <h2>Recomendaciones</h2>
              </div>
              <div className="mini-grid">
                {recommendations.map((rec, idx) => {
                  const node = rec.mediaRecommendation!;
                  return (
                    <button
                      key={`${node.id}-${idx}`}
                      className="mini-card"
                      onClick={() => onOpenDetail(node.id)}
                    >
                      <div className="mini-cover">
                        {node.coverImage?.medium ? (
                          <img src={node.coverImage.medium} alt="" loading="lazy" />
                        ) : (
                          <span>{mediaTitle(node).slice(0, 1)}</span>
                        )}
                      </div>
                      <div className="mini-info">
                        <span className="mini-title">{mediaTitle(node)}</span>
                        <span className="muted tiny">
                          {formatLabel(node.format)}
                          {node.averageScore ? ` · ★ ${(node.averageScore / 10).toFixed(1)}` : ""}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="detail-col-side">
          {(entry || loggedIn) && (
            <section className="panel glass">
              <div className="panel-header">
                <h2>Tu progreso</h2>
                {entry && (
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditOpen(true)}>
                    <Pencil size={14} /> Editar
                  </button>
                )}
              </div>
              {entry ? (
                <div className="progress-panel">
                  <div className="progress-big">
                    <span>
                      {entry.status === "COMPLETED" ? "Completado" : `Progreso: ${entry.progress}${total ? ` / ${total}` : ""}`}
                    </span>
                    {total ? (
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{ width: `${Math.min(100, (entry.progress / total) * 100)}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                  <dl className="info-list">
                    <div>
                      <dt>Estado</dt>
                      <dd>{entry.status}</dd>
                    </div>
                    <div>
                      <dt>Nota</dt>
                      <dd>{entry.score ? `${entry.score}/100` : "Sin nota"}</dd>
                    </div>
                    {entry.repeat ? (
                      <div>
                        <dt>Repeticiones</dt>
                        <dd>{entry.repeat}</dd>
                      </div>
                    ) : null}
                    {entry.startedAt?.year ? (
                      <div>
                        <dt>Inicio</dt>
                        <dd>{fuzzyDateText(entry.startedAt)}</dd>
                      </div>
                    ) : null}
                    {entry.completedAt?.year ? (
                      <div>
                        <dt>Fin</dt>
                        <dd>{fuzzyDateText(entry.completedAt)}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {entry.notes ? <p className="notes-box">{entry.notes}</p> : null}
                </div>
              ) : (
                <div className="progress-panel">
                  <p className="muted">
                    Este título todavía no está en tu lista. Añádelo para llevar el progreso y
                    recibir avisos de nuevos episodios.
                  </p>
                  <button className="btn btn-primary btn-block" onClick={() => setEditOpen(true)}>
                    Añadir a mi lista
                  </button>
                </div>
              )}
            </section>
          )}

          <section className="panel glass">
            <div className="panel-header">
              <h2>
                <CalendarClock size={18} /> Próximo episodio
              </h2>
            </div>
            {nextAir ? (
              <div className="next-air-box">
                <span className="next-air-ep">Episodio {nextAir.episode}</span>
                <span className="muted small">
                  {formatDay(nextAir.airingAt)} · {formatTime(nextAir.airingAt)}
                </span>
                <span className="next-air-count">
                  {nextAir.airingAt > Date.now() / 1000 ? (
                    <Countdown targetTsSeconds={nextAir.airingAt} />
                  ) : (
                    "Emitido"
                  )}
                </span>
                <span className="muted tiny">{formatDateLong(nextAir.airingAt * 1000)}</span>
              </div>
            ) : (
              <p className="muted small">
                {media.status === "RELEASING"
                  ? "Sin próximo episodio programado por el momento."
                  : "No hay más episodios en emisión."}
              </p>
            )}
          </section>

          <section className="panel glass">
            <div className="panel-header">
              <h2>
                <Clock3 size={18} /> Tiempo de visionado
              </h2>
            </div>
            <div className="time-box">
              {planner.remainingItems != null ? (
                <p>
                  {planner.remainingItems > 0 ? (
                    <>
                      Te {kind === "manga" ? "quedan" : "quedan"}{" "}
                      <strong>
                        {planner.remainingItems} {kind === "manga" ? "capítulos" : "episodios"}
                      </strong>
                      {planner.minutesLeft != null ? (
                        <>
                          {" "}
                          · ≈ <strong>{formatMinutesEs(planner.minutesLeft)}</strong>
                        </>
                      ) : null}
                    </>
                  ) : (
                    <strong>¡Ya lo tienes completado!</strong>
                  )}
                </p>
              ) : (
                <p className="muted small">
                  {kind === "anime" && media.duration
                    ? `Duración por episodio: ${media.duration} min. El total de episodios aún no se conoce.`
                    : "No se conoce el total de episodios/capítulos."}
                </p>
              )}

              {planner.remainingItems != null && planner.remainingItems > 0 && (
                <>
                  <label className="field">
                    <span>¿Cuánto tiempo le dedicas al día?</span>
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
                  {planner.finish ? (
                    <p className="finish-line">
                      Terminarías el <strong>{formatDateLong(planner.finish.getTime())}</strong>
                    </p>
                  ) : null}
                </>
              )}
              {planner.minutesLeft != null && planner.remainingItems === 0 && (
                <p className="muted small">
                  {total} {kind === "manga" ? "capítulos" : "episodios"} ·{" "}
                  {formatMinutesEs(
                    (total ?? 0) * (kind === "manga" ? settings.manga_minutes_per_chapter || 5 : media.duration || 24),
                  )}{" "}
                  en total.
                </p>
              )}
            </div>
          </section>

          <section className="panel glass">
            <div className="panel-header">
              <h2>
                <Tag size={18} /> Información
              </h2>
            </div>
            <dl className="info-list">
              {studios.length > 0 && (
                <div>
                  <dt>Estudio</dt>
                  <dd>{studios.map((s) => s.name).join(", ")}</dd>
                </div>
              )}
              <div>
                <dt>Formato</dt>
                <dd>{formatLabel(media.format)}</dd>
              </div>
              <div>
                <dt>Estado</dt>
                <dd>{mediaStatusLabel(media.status)}</dd>
              </div>
              {media.source && (
                <div>
                  <dt>Origen</dt>
                  <dd>{sourceLabel(media.source)}</dd>
                </div>
              )}
              {media.startDate?.year && (
                <div>
                  <dt>Estreno</dt>
                  <dd>{fuzzyDateText(media.startDate)}</dd>
                </div>
              )}
              {media.endDate?.year && (
                <div>
                  <dt>Fin</dt>
                  <dd>{fuzzyDateText(media.endDate)}</dd>
                </div>
              )}
              <div>
                <dt>Popularidad</dt>
                <dd>{media.popularity ? media.popularity.toLocaleString("es-ES") : "—"}</dd>
              </div>
              <div>
                <dt>Favoritos</dt>
                <dd>{media.favourites ? media.favourites.toLocaleString("es-ES") : "—"}</dd>
              </div>
            </dl>
            {nonSpoilerTags.length > 0 && (
              <div className="tag-cloud">
                {nonSpoilerTags.map((t) => (
                  <span key={t.id} className="badge badge-soft tiny-badge">
                    {t.name}
                  </span>
                ))}
              </div>
            )}
          </section>

          {(media.externalLinks?.length ?? 0) > 0 && (
            <section className="panel glass">
              <div className="panel-header">
                <h2>Enlaces oficiales</h2>
              </div>
              <div className="link-list">
                {media.externalLinks!
                  .filter((l) => l.url?.startsWith("http"))
                  .map((l) => (
                    <button key={l.id} className="link-btn" onClick={() => api.openUrl(l.url)}>
                      <ExternalLink size={14} />
                      <span>{l.site}</span>
                      <em>{stripAnilistUrl(l.url)}</em>
                    </button>
                  ))}
              </div>
            </section>
          )}

          <section className="panel glass">
            <div className="panel-header">
              <h2>Stremio</h2>
              {mapping?.mapped ? <span className="badge badge-success">Mapeado</span> : null}
            </div>
            {mapping?.mapped ? (
              <p className="muted small">
                ID de IMDb: <strong>{mapping.imdb_id}</strong> ({mapping.stremio_type === "movie" ? "película" : "serie"})
              </p>
            ) : (
              <p className="muted small">
                No se encontró un ID de IMDb para este título. Puedes añadirlo manualmente para
                abrirlo en Stremio y sincronizar el progreso.
              </p>
            )}
            <div className="manual-map">
              <input
                value={manualImdb}
                onChange={(e) => setManualImdb(e.target.value)}
                placeholder="tt1234567"
                aria-label="ID de IMDb"
              />
              <select value={manualType} onChange={(e) => setManualType(e.target.value)}>
                <option value="series">Serie</option>
                <option value="movie">Película</option>
              </select>
              <button className="btn btn-outline btn-sm" onClick={saveManualMapping} disabled={mappingBusy}>
                <Save size={14} /> {mappingBusy ? "Guardando…" : "Guardar mapeo"}
              </button>
            </div>
            <p className="muted tiny">
              El ID de IMDb aparece en la URL de la ficha en imdb.com (por ejemplo, tt1234567).
            </p>
          </section>
        </aside>
      </div>

      <EditEntryModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        media={media}
        entry={entry}
        onChanged={() => {
          onDataChanged();
          setReload((r) => r + 1);
        }}
      />
    </div>
  );
}
