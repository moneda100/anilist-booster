import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Clock3,
  Heart,
  ListVideo,
  Medal,
  RefreshCw,
  Star,
  Tv,
  UserRound,
} from "lucide-react";
import { api, errText, toast } from "../lib/api";
import {
  coverUrl,
  formatMinutes,
  mediaTitle,
  relativeTime,
  scoreText,
} from "../lib/format";
import type { FavouriteMedia, Viewer } from "../lib/types";

interface PerfilProps {
  viewer: Viewer | null;
  onViewerUpdated: (viewer: Viewer) => void;
  onOpenDetail: (id: number) => void;
}

const STATUS_ES: Record<string, string> = {
  CURRENT: "Viendo",
  COMPLETED: "Completados",
  PAUSED: "Pausados",
  DROPPED: "Abandonados",
  PLANNING: "Planeados",
  REPEATING: "Repitiendo",
};

const FORMAT_ES: Record<string, string> = {
  TV: "TV",
  TV_SHORT: "TV corta",
  MOVIE: "Película",
  SPECIAL: "Especial",
  OVA: "OVA",
  ONA: "ONA",
  MUSIC: "Música",
  MANGA: "Manga",
  NOVEL: "Novela",
  ONE_SHOT: "One-shot",
};

function StatCard({
  icon,
  label,
  value,
  sub,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  tone: string;
}) {
  return (
    <div className="stat-card glass">
      <div className={`stat-icon ${tone}`}>{icon}</div>
      <div>
        <span className="stat-value">{value}</span>
        <span className="stat-label">{label}</span>
        {sub ? <span className="stat-sub">{sub}</span> : null}
      </div>
    </div>
  );
}

function BarRow({
  label,
  value,
  max,
  suffix,
  color = "accent",
}: {
  label: string;
  value: number;
  max: number;
  suffix?: string;
  color?: string;
}) {
  const pct = max > 0 ? Math.max(3, Math.round((value / max) * 100)) : 0;
  return (
    <div className="bar-row">
      <span className="bar-label">{label}</span>
      <div className="bar-track">
        <div className={`bar-fill ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="bar-value">
        {value.toLocaleString("es-ES")}
        {suffix ?? ""}
      </span>
    </div>
  );
}

function FavouriteCard({
  item,
  onOpen,
}: {
  item: FavouriteMedia;
  onOpen: (id: number) => void;
}) {
  const cover = item.coverImage?.medium || item.coverImage?.large || "";
  return (
    <button className="fav-card glass-hover" onClick={() => onOpen(item.id)} title={mediaTitle({ id: item.id, title: item.title })}>
      <div className="fav-cover">
        {cover ? <img src={cover} alt="" loading="lazy" /> : <span>{mediaTitle({ id: item.id, title: item.title }).slice(0, 1)}</span>}
      </div>
      <span className="fav-title">{mediaTitle({ id: item.id, title: item.title })}</span>
    </button>
  );
}

export default function Perfil({ viewer, onViewerUpdated, onOpenDetail }: PerfilProps) {
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [favTab, setFavTab] = useState<"anime" | "manga">("anime");
  const [mangaStatsOpen, setMangaStatsOpen] = useState(true);

  async function refresh() {
    setRefreshing(true);
    setError("");
    try {
      const v = await api.getViewer(true);
      onViewerUpdated(v);
      toast("Perfil actualizado desde AniList", "success");
    } catch (e) {
      setError(errText(e));
    } finally {
      setRefreshing(false);
    }
  }

  const anime = viewer?.statistics?.anime;
  const manga = viewer?.statistics?.manga;

  const animeGenres = useMemo(
    () =>
      [...(anime?.genres ?? [])]
        .sort((a, b) => (b.minutesWatched ?? b.count ?? 0) - (a.minutesWatched ?? a.count ?? 0))
        .slice(0, 8),
    [anime],
  );
  const mangaGenres = useMemo(
    () => [...(manga?.genres ?? [])].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 6),
    [manga],
  );
  const animeFormats = useMemo(
    () => [...(anime?.formats ?? [])].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)).slice(0, 6),
    [anime],
  );
  const animeStatuses = useMemo(
    () => [...(anime?.statuses ?? [])].sort((a, b) => (b.count ?? 0) - (a.count ?? 0)),
    [anime],
  );
  const scores = useMemo(
    () => [...(anime?.scores ?? [])].sort((a, b) => (a.score ?? 0) - (b.score ?? 0)),
    [anime],
  );
  const maxScoreCount = useMemo(
    () => Math.max(1, ...scores.map((s) => s.count ?? 0)),
    [scores],
  );

  const favsAnime = viewer?.favourites?.anime?.nodes ?? [];
  const favsManga = viewer?.favourites?.manga?.nodes ?? [];

  if (!viewer) {
    return (
      <div className="page">
        <div className="empty-state glass">
          <UserRound size={34} />
          <p>No hay datos de perfil disponibles.</p>
        </div>
      </div>
    );
  }

  const minutes = anime?.minutesWatched ?? 0;
  const days = (minutes / 1440).toFixed(1);

  return (
    <div className="page fade-in profile-page">
      <section className="profile-hero glass">
        {viewer.bannerImage && (
          <div
            className="profile-banner"
            style={{ backgroundImage: `url("${viewer.bannerImage.replace(/"/g, "%22")}")` }}
          />
        )}
        <div className="profile-hero-content">
          {viewer.avatar?.large || viewer.avatar?.medium ? (
            <img
              className="profile-avatar"
              src={viewer.avatar.large || viewer.avatar.medium || ""}
              alt={viewer.name}
            />
          ) : (
            <div className="profile-avatar avatar-fallback">{viewer.name?.charAt(0) || "U"}</div>
          )}
          <div className="profile-meta">
            <span className="eyebrow">Perfil de AniList</span>
            <h1>{viewer.name}</h1>
            <div className="meta-chips">
              <span className="meta-chip">ID {viewer.id}</span>
              <span className="meta-chip">Formato de nota: {viewer.mediaListOptions?.scoreFormat || "—"}</span>
            </div>
          </div>
          <div className="header-actions">
            <button className="btn btn-outline" onClick={refresh} disabled={refreshing}>
              <RefreshCw size={15} className={refreshing ? "spin" : ""} />
              {refreshing ? "Actualizando…" : "Actualizar perfil"}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => api.openUrl(`https://anilist.co/user/${viewer.name}`)}
            >
              Ver en AniList
            </button>
          </div>
        </div>
      </section>

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
        </div>
      )}

      <section className="stat-grid profile-stats">
        <StatCard
          icon={<Tv size={20} />}
          label="Animes en tu lista"
          value={(anime?.count ?? 0).toLocaleString("es-ES")}
          tone="accent"
        />
        <StatCard
          icon={<ListVideo size={20} />}
          label="Episodios vistos"
          value={(anime?.episodesWatched ?? 0).toLocaleString("es-ES")}
          tone="cyan"
        />
        <StatCard
          icon={<Clock3 size={20} />}
          label="Tiempo total viendo anime"
          value={formatMinutes(minutes)}
          sub={`${days} días completos`}
          tone="green"
        />
        <StatCard
          icon={<Star size={20} />}
          label="Nota media (anime)"
          value={anime?.meanScore ? scoreText(anime.meanScore) : "—"}
          tone="amber"
        />
      </section>

      <div className="profile-columns">
        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <Medal size={18} /> Estadísticas de anime
            </h2>
          </div>

          <h3 className="sub-heading">Géneros favoritos</h3>
          {animeGenres.length > 0 ? (
            <div className="bars">
              {animeGenres.map((g) => (
                <BarRow
                  key={g.genre}
                  label={g.genre}
                  value={g.minutesWatched ?? g.count ?? 0}
                  max={Math.max(1, ...animeGenres.map((x) => x.minutesWatched ?? x.count ?? 0))}
                  suffix={g.minutesWatched ? " min" : ""}
                  color="accent"
                />
              ))}
            </div>
          ) : (
            <p className="muted small">Sin datos de géneros todavía.</p>
          )}

          <div className="two-cols">
            <div>
              <h3 className="sub-heading">Formatos</h3>
              {animeFormats.length > 0 ? (
                <div className="mini-bars">
                  {animeFormats.map((f) => (
                    <div key={f.format ?? "?"} className="mini-bar-row">
                      <span>{FORMAT_ES[f.format ?? ""] ?? f.format ?? "—"}</span>
                      <strong>{f.count ?? 0}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted small">—</p>
              )}
            </div>
            <div>
              <h3 className="sub-heading">Estados</h3>
              {animeStatuses.length > 0 ? (
                <div className="mini-bars">
                  {animeStatuses.map((s) => (
                    <div key={s.status ?? "?"} className="mini-bar-row">
                      <span>{STATUS_ES[s.status ?? ""] ?? s.status ?? "—"}</span>
                      <strong>{s.count ?? 0}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted small">—</p>
              )}
            </div>
          </div>

          {scores.length > 0 && (
            <>
              <h3 className="sub-heading">Distribución de notas</h3>
              <div className="score-chart">
                {scores.map((s) => (
                  <div key={s.score ?? 0} className="score-col" title={`${s.score ?? 0}: ${s.count ?? 0} títulos`}>
                    <div className="score-bar-wrap">
                      <div
                        className="score-bar"
                        style={{ height: `${Math.max(4, Math.round(((s.count ?? 0) / maxScoreCount) * 100))}%` }}
                      />
                    </div>
                    <span className="score-axis">{s.score ?? 0}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>

        <section className="panel glass">
          <div className="panel-header">
            <h2>
              <BookOpen size={18} /> Estadísticas de manga
            </h2>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setMangaStatsOpen((v) => !v)}
            >
              {mangaStatsOpen ? "Ocultar" : "Mostrar"}
            </button>
          </div>
          {mangaStatsOpen && (
            <>
              <div className="manga-stat-grid">
                <div>
                  <span className="big-num">{(manga?.count ?? 0).toLocaleString("es-ES")}</span>
                  <span className="muted small">Mangas en tu lista</span>
                </div>
                <div>
                  <span className="big-num">{(manga?.chaptersRead ?? 0).toLocaleString("es-ES")}</span>
                  <span className="muted small">Capítulos leídos</span>
                </div>
                <div>
                  <span className="big-num">{(manga?.volumesRead ?? 0).toLocaleString("es-ES")}</span>
                  <span className="muted small">Tomos leídos</span>
                </div>
                <div>
                  <span className="big-num">{manga?.meanScore ? scoreText(manga.meanScore) : "—"}</span>
                  <span className="muted small">Nota media</span>
                </div>
              </div>
              <h3 className="sub-heading">Géneros favoritos</h3>
              {mangaGenres.length > 0 ? (
                <div className="bars">
                  {mangaGenres.map((g) => (
                    <BarRow
                      key={g.genre}
                      label={g.genre}
                      value={g.count ?? 0}
                      max={Math.max(1, ...mangaGenres.map((x) => x.count ?? 0))}
                      color="cyan"
                    />
                  ))}
                </div>
              ) : (
                <p className="muted small">Sin datos de géneros todavía.</p>
              )}
            </>
          )}
        </section>
      </div>

      <section className="panel glass favourites-panel">
        <div className="panel-header">
          <h2>
            <Heart size={18} /> Favoritos
          </h2>
          <div className="segmented">
            <button className={favTab === "anime" ? "active" : ""} onClick={() => setFavTab("anime")}>
              Anime · {favsAnime.length}
            </button>
            <button className={favTab === "manga" ? "active" : ""} onClick={() => setFavTab("manga")}>
              Manga · {favsManga.length}
            </button>
          </div>
        </div>
        {(favTab === "anime" ? favsAnime : favsManga).length === 0 ? (
          <p className="muted small">
            No tienes {favTab === "anime" ? "animes" : "mangas"} marcados como favoritos en AniList.
          </p>
        ) : (
          <div className="fav-grid">
            {(favTab === "anime" ? favsAnime : favsManga).map((item) => (
              <FavouriteCard key={item.id} item={item} onOpen={onOpenDetail} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
