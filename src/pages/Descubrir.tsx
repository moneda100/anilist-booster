import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Filter,
  RefreshCw,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api, errText } from "../lib/api";
import { coverUrl, mediaTitle } from "../lib/format";
import {
  currentSeason,
  nextSeason,
  prevSeason,
  seasonLabel,
} from "../lib/format";
import type { Media, MediaPage, MediaType } from "../lib/types";
import MediaCard from "../components/MediaCard";

interface DescubrirProps {
  onOpenDetail: (id: number) => void;
}

const GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Ecchi",
  "Fantasy",
  "Horror",
  "Mahou Shoujo",
  "Mecha",
  "Music",
  "Mystery",
  "Psychological",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller",
];

const GENRE_ES: Record<string, string> = {
  Action: "Acción",
  Adventure: "Aventura",
  Comedy: "Comedia",
  Drama: "Drama",
  Ecchi: "Ecchi",
  Fantasy: "Fantasía",
  Horror: "Terror",
  "Mahou Shoujo": "Chicas mágicas",
  Mecha: "Mecha",
  Music: "Música",
  Mystery: "Misterio",
  Psychological: "Psicológico",
  Romance: "Romance",
  "Sci-Fi": "Ciencia ficción",
  "Slice of Life": "Recuentos de la vida",
  Sports: "Deportes",
  Supernatural: "Sobrenatural",
  Thriller: "Suspense",
};

const ANIME_FORMATS = [
  { v: "", l: "Cualquier formato" },
  { v: "TV", l: "Serie de TV" },
  { v: "TV_SHORT", l: "Serie corta" },
  { v: "MOVIE", l: "Película" },
  { v: "OVA", l: "OVA" },
  { v: "ONA", l: "ONA" },
  { v: "SPECIAL", l: "Especial" },
];

const MANGA_FORMATS = [
  { v: "", l: "Cualquier formato" },
  { v: "MANGA", l: "Manga" },
  { v: "NOVEL", l: "Novela ligera" },
  { v: "ONE_SHOT", l: "One-shot" },
];

const STATUSES = [
  { v: "", l: "Cualquier estado" },
  { v: "RELEASING", l: "En emisión" },
  { v: "FINISHED", l: "Finalizado" },
  { v: "NOT_YET_RELEASED", l: "Próximamente" },
];

const SORTS = [
  { v: "trending", l: "En tendencia" },
  { v: "popular", l: "Más populares" },
  { v: "score", l: "Mejor puntuados" },
  { v: "favourites", l: "Más favoritos" },
  { v: "newest", l: "Más recientes" },
  { v: "title", l: "Título (A–Z)" },
];

const SEASONS = [
  { v: "WINTER", l: "Invierno" },
  { v: "SPRING", l: "Primavera" },
  { v: "SUMMER", l: "Verano" },
  { v: "FALL", l: "Otoño" },
];

export default function Descubrir({ onOpenDetail }: DescubrirProps) {
  const [type, setType] = useState<MediaType>("ANIME");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [format, setFormat] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("trending");
  const [season, setSeason] = useState("");
  const [seasonYear, setSeasonYear] = useState<number>(() => currentSeason().year);
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<MediaPage | null>(null);
  const [featured, setFeatured] = useState<Media[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setPage(1);
    }, 450);
    return () => window.clearTimeout(id);
  }, [query]);

  const buildParams = useCallback(
    (targetPage: number, force = false) => ({
      page: targetPage,
      perPage: 30,
      type,
      search: debouncedQuery || undefined,
      genre: genre || undefined,
      format: format || undefined,
      status: status || undefined,
      season: type === "ANIME" && !debouncedQuery && season ? season : undefined,
      seasonYear: type === "ANIME" && !debouncedQuery && season ? seasonYear : undefined,
      sort: debouncedQuery ? "search" : sort,
      includeAdult: false,
      refresh: force,
    }),
    [type, debouncedQuery, genre, format, status, season, seasonYear, sort],
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    api
      .searchMedia(buildParams(page, refresh))
      .then((res) => {
        if (alive) setResult(res);
      })
      .catch((e) => {
        if (alive) setError(errText(e));
      })
      .finally(() => {
        if (alive) {
          setLoading(false);
          setRefresh(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [buildParams, page, refresh]);

  // Página 1 de tendencias para el banner destacado
  useEffect(() => {
    if (debouncedQuery) {
      setFeatured([]);
      return;
    }
    let alive = true;
    api
      .searchMedia({ page: 1, perPage: 8, type, sort: "trending" })
      .then((res) => {
        if (alive) setFeatured((res.media ?? []).filter((m) => m.bannerImage).slice(0, 5));
      })
      .catch(() => {
        if (alive) setFeatured([]);
      });
    return () => {
      alive = false;
    };
  }, [type, debouncedQuery]);

  const media = useMemo(() => result?.media ?? [], [result]);
  const info = result?.pageInfo;
  const totalPages = Math.min(info?.lastPage ?? 1, 50);
  const hasNext = info?.hasNextPage ?? false;
  const activeFilters =
    (genre ? 1 : 0) + (format ? 1 : 0) + (status ? 1 : 0) + (season ? 1 : 0);

  function resetFilters() {
    setGenre("");
    setFormat("");
    setStatus("");
    setSeason("");
    setSort("trending");
    setPage(1);
  }

  function switchType(next: MediaType) {
    setType(next);
    setFormat("");
    setStatus("");
    setSeason("");
    if (next === "MANGA") setGenre("");
    setPage(1);
  }

  function applySeason(kind: "prev" | "current" | "next") {
    const base =
      season && seasonYear ? { season, year: seasonYear } : currentSeason();
    const target = kind === "prev" ? prevSeason(base.season, base.year) : kind === "next" ? nextSeason(base.season, base.year) : currentSeason();
    setSeason(target.season);
    setSeasonYear(target.year);
    setPage(1);
  }

  const seasonIsCurrent = useMemo(() => {
    if (!season) return false;
    const c = currentSeason();
    return season === c.season && seasonYear === c.year;
  }, [season, seasonYear]);

  return (
    <div className="page fade-in discover-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Explora AniList</span>
          <h1>
            Descubrir <Sparkles size={22} className="inline-icon" />
          </h1>
          <p className="muted">
            Busca anime y manga, filtra por género o temporada y encuentra tu próxima obsesión.
          </p>
        </div>
        <div className="header-actions">
          <div className="segmented">
            <button className={type === "ANIME" ? "active" : ""} onClick={() => switchType("ANIME")}>
              Anime
            </button>
            <button className={type === "MANGA" ? "active" : ""} onClick={() => switchType("MANGA")}>
              Manga
            </button>
          </div>
        </div>
      </header>

      {featured.length > 0 && !debouncedQuery && page === 1 && (
        <section className="featured-strip">
          {featured.map((m) => (
            <button
              key={m.id}
              className="featured-card glass-hover"
              onClick={() => onOpenDetail(m.id)}
              title={mediaTitle(m)}
            >
              <div
                className="featured-bg"
                style={{ backgroundImage: `url("${(m.bannerImage || coverUrl(m)).replace(/"/g, "%22")}")` }}
              />
              <div className="featured-shade" />
              <div className="featured-info">
                <span className="badge badge-accent">{seasonLabel(m.season) || "Tendencia"}</span>
                <span className="featured-title">{mediaTitle(m)}</span>
                {m.genres?.length ? (
                  <span className="featured-genres">{m.genres.slice(0, 3).join(" · ")}</span>
                ) : null}
              </div>
            </button>
          ))}
        </section>
      )}

      <div className="search-panel glass">
        <div className="search-row">
          <div className="search-input search-input-lg">
            <Search size={18} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={type === "ANIME" ? "Buscar anime por título…" : "Buscar manga por título…"}
              aria-label="Buscar"
            />
            {query && (
              <button className="icon-btn" onClick={() => setQuery("")} aria-label="Borrar búsqueda">
                <X size={15} />
              </button>
            )}
          </div>
          <button
            className={`btn ${showFilters || activeFilters > 0 ? "btn-primary" : "btn-outline"}`}
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter size={15} /> Filtros{activeFilters > 0 ? ` (${activeFilters})` : ""}
          </button>
        </div>

        {showFilters && (
          <div className="filter-grid">
            {type === "ANIME" && (
              <label className="field">
                <span>Género</span>
                <select value={genre} onChange={(e) => { setGenre(e.target.value); setPage(1); }}>
                  <option value="">Cualquier género</option>
                  {GENRES.map((g) => (
                    <option key={g} value={g}>{GENRE_ES[g] ?? g}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="field">
              <span>Formato</span>
              <select value={format} onChange={(e) => { setFormat(e.target.value); setPage(1); }}>
                {(type === "ANIME" ? ANIME_FORMATS : MANGA_FORMATS).map((f) => (
                  <option key={f.v} value={f.v}>{f.l}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Estado</span>
              <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                {STATUSES.map((s) => (
                  <option key={s.v} value={s.v}>{s.l}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Ordenar por</span>
              <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}>
                {SORTS.map((s) => (
                  <option key={s.v} value={s.v}>{s.l}</option>
                ))}
              </select>
            </label>
            {type === "ANIME" && !debouncedQuery && (
              <div className="field season-field">
                <span>Temporada</span>
                <div className="season-row">
                  <button className="btn btn-ghost btn-sm" onClick={() => applySeason("prev")} title="Temporada anterior">
                    <ChevronLeft size={14} />
                  </button>
                  <select
                    value={season}
                    onChange={(e) => { setSeason(e.target.value); setPage(1); }}
                  >
                    <option value="">Cualquier temporada</option>
                    {SEASONS.map((s) => (
                      <option key={s.v} value={s.v}>{s.l}</option>
                    ))}
                  </select>
                  <input
                    className="year-input"
                    type="number"
                    min={1940}
                    max={2100}
                    value={seasonYear}
                    onChange={(e) => { setSeasonYear(Number(e.target.value) || currentSeason().year); setPage(1); }}
                  />
                  <button className="btn btn-ghost btn-sm" onClick={() => applySeason("next")} title="Temporada siguiente">
                    <ChevronRight size={14} />
                  </button>
                </div>
                <div className="quick-chips">
                  <button className={`chip ${seasonIsCurrent ? "active" : ""}`} onClick={() => applySeason("current")}>
                    Temporada actual
                  </button>
                  {season && (
                    <button className="chip" onClick={() => { setSeason(""); setPage(1); }}>
                      Quitar temporada
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeFilters > 0 && (
          <div className="active-filters">
            <span className="muted small">Filtros activos:</span>
            {genre && (
              <button className="chip active" onClick={() => { setGenre(""); setPage(1); }}>
                {GENRE_ES[genre] ?? genre} <X size={12} />
              </button>
            )}
            {format && (
              <button className="chip active" onClick={() => { setFormat(""); setPage(1); }}>
                {[...ANIME_FORMATS, ...MANGA_FORMATS].find((f) => f.v === format)?.l ?? format} <X size={12} />
              </button>
            )}
            {status && (
              <button className="chip active" onClick={() => { setStatus(""); setPage(1); }}>
                {STATUSES.find((s) => s.v === status)?.l ?? status} <X size={12} />
              </button>
            )}
            {season && (
              <button className="chip active" onClick={() => { setSeason(""); setPage(1); }}>
                {seasonLabel(season)} {seasonYear} <X size={12} />
              </button>
            )}
            <button className="link-btn-inline" onClick={resetFilters}>
              Limpiar todo
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button className="btn btn-sm btn-outline" onClick={() => setRefresh(true)}>
            <RefreshCw size={14} /> Reintentar
          </button>
        </div>
      )}

      <section className="section">
        <div className="section-header">
          <div>
            <h2>
              {debouncedQuery
                ? `Resultados para «${debouncedQuery}»`
                : season
                  ? `${seasonLabel(season)} ${seasonYear}`
                  : "Tendencias ahora"}
            </h2>
            {info?.total ? (
              <p className="muted small">
                {info.total.toLocaleString("es-ES")} títulos · página {info.currentPage ?? page} de {totalPages}
              </p>
            ) : null}
          </div>
        </div>

        {loading ? (
          <div className="page-loading">
            <div className="spinner" />
            <p>Buscando en AniList…</p>
          </div>
        ) : media.length === 0 ? (
          <div className="empty-state glass">
            <Compass size={34} />
            <p>No se encontraron resultados con estos filtros.</p>
            <button className="btn btn-outline btn-sm" onClick={resetFilters}>
              Limpiar filtros
            </button>
          </div>
        ) : (
          <>
            <div className={`media-grid ${loading ? "is-loading" : ""}`}>
              {media.map((m) => (
                <MediaCard key={m.id} media={m} onOpen={onOpenDetail} />
              ))}
            </div>
            <div className="pagination">
              <button
                className="btn btn-ghost btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={16} /> Anterior
              </button>
              <span className="muted small">
                Página {page} de {totalPages}
              </span>
              <button
                className="btn btn-ghost btn-sm"
                disabled={!hasNext && page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Siguiente <ChevronRight size={16} />
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
