import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, RefreshCw, Search } from "lucide-react";
import { api, errText, toast } from "../lib/api";
import { LIST_STATUSES, listStatusLabel, mediaTitle } from "../lib/format";
import type { ListEntry, ListStatus, MediaType } from "../lib/types";
import MediaCard from "../components/MediaCard";

interface MiListaProps {
  tick: number;
  onOpenDetail: (id: number) => void;
  onDataChanged: () => void;
}

type SortKey = "updated" | "title" | "score" | "progress" | "next";

const PAGE_SIZE = 48;

export default function MiLista({ tick, onOpenDetail, onDataChanged }: MiListaProps) {
  const [mediaType, setMediaType] = useState<MediaType>("ANIME");
  const [entriesByType, setEntriesByType] = useState<Record<MediaType, ListEntry[] | undefined>>({
    ANIME: undefined,
    MANGA: undefined,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ListStatus>("ALL");
  const [query, setQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("updated");
  const [page, setPage] = useState(1);

  const entries = entriesByType[mediaType];

  async function load(type: MediaType, refresh = false) {
    if (refresh) setRefreshing(true);
    else if (!entriesByType[type]) setLoading(true);
    setError("");
    try {
      const list = await api.getUserList(type, refresh);
      setEntriesByType((prev) => ({ ...prev, [type]: list }));
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!entriesByType[mediaType]) load(mediaType, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaType]);

  useEffect(() => {
    if (tick > 0) load(mediaType, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  useEffect(() => {
    setPage(1);
  }, [statusFilter, query, sortBy, mediaType]);

  const list = entries ?? [];
  const counts = useMemo(() => {
    const map: Record<string, number> = { ALL: list.length };
    for (const e of list) map[e.status] = (map[e.status] ?? 0) + 1;
    return map;
  }, [list]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = list.filter((entry) => {
      if (statusFilter !== "ALL" && entry.status !== statusFilter) return false;
      if (q) {
        const m = entry.media;
        if (!m) return false;
        const hay = [m.title?.romaji, m.title?.english, m.title?.native, m.title?.userPreferred]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    out.sort((a, b) => {
      const ma = a.media;
      const mb = b.media;
      switch (sortBy) {
        case "title":
          return mediaTitle(ma).localeCompare(mediaTitle(mb), "es", { sensitivity: "base" });
        case "score":
          return (b.score ?? 0) - (a.score ?? 0);
        case "progress":
          return (b.progress ?? 0) - (a.progress ?? 0);
        case "next": {
          const na = ma?.nextAiringEpisode?.airingAt ?? Number.MAX_SAFE_INTEGER;
          const nb = mb?.nextAiringEpisode?.airingAt ?? Number.MAX_SAFE_INTEGER;
          return na - nb;
        }
        default:
          return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
      }
    });
    return out;
  }, [list, statusFilter, query, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  async function refresh() {
    await load(mediaType, true);
    onDataChanged();
    toast("Lista actualizada desde AniList", "success");
  }

  return (
    <div className="page fade-in">
      <header className="page-header">
        <div>
          <span className="eyebrow">Tu colección</span>
          <h1>Mi Lista</h1>
          <p className="muted">
            {list.length > 0
              ? `${list.length} títulos en ${mediaType === "ANIME" ? "anime" : "manga"} · ${counts.CURRENT ?? 0} en curso`
              : "Gestiona tu progreso de AniList con un par de clics."}
          </p>
        </div>
        <div className="header-actions">
          <div className="segmented">
            <button
              className={mediaType === "ANIME" ? "active" : ""}
              onClick={() => setMediaType("ANIME")}
            >
              Anime
            </button>
            <button
              className={mediaType === "MANGA" ? "active" : ""}
              onClick={() => setMediaType("MANGA")}
            >
              Manga
            </button>
          </div>
          <button className="btn btn-ghost" onClick={refresh} disabled={refreshing}>
            <RefreshCw size={16} className={refreshing ? "spin" : ""} />
            {refreshing ? "Actualizando…" : "Recargar"}
          </button>
        </div>
      </header>

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button className="btn btn-sm btn-outline" onClick={() => load(mediaType, true)}>
            Reintentar
          </button>
        </div>
      )}

      <div className="list-toolbar glass">
        <div className="chip-row">
          <button
            className={`chip ${statusFilter === "ALL" ? "active" : ""}`}
            onClick={() => setStatusFilter("ALL")}
          >
            Todos <span className="chip-count">{counts.ALL ?? 0}</span>
          </button>
          {LIST_STATUSES.map((s) => (
            <button
              key={s}
              className={`chip ${statusFilter === s ? "active" : ""}`}
              onClick={() => setStatusFilter(s)}
            >
              {listStatusLabel(s, mediaType)} <span className="chip-count">{counts[s] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="toolbar-row">
          <div className="search-input">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar en mi lista…"
            />
          </div>
          <label className="inline-field">
            <span>Ordenar por</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)}>
              <option value="updated">Actualizado recientemente</option>
              <option value="next">Próximo estreno</option>
              <option value="progress">Mayor progreso</option>
              <option value="score">Mejor nota</option>
              <option value="title">Título (A–Z)</option>
            </select>
          </label>
        </div>
      </div>

      {loading && !entries ? (
        <div className="page-loading">
          <div className="spinner" />
          <p>Cargando tu lista de {mediaType === "ANIME" ? "anime" : "manga"}…</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state glass">
          <p>
            {list.length === 0
              ? `Tu lista de ${mediaType === "ANIME" ? "anime" : "manga"} está vacía.`
              : "No hay títulos que coincidan con los filtros."}
          </p>
        </div>
      ) : (
        <>
          <div className="media-grid">
            {visible.map((entry) => (
              <MediaCard
                key={entry.id}
                media={
                  entry.media ?? {
                    id: 0,
                    title: { romaji: "Sin título" },
                  }
                }
                entry={entry}
                onOpen={onOpenDetail}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <div className="pagination">
              <button
                className="btn btn-ghost btn-sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft size={16} /> Anterior
              </button>
              <span className="muted small">
                Página {safePage} de {totalPages} · {filtered.length} títulos
              </span>
              <button
                className="btn btn-ghost btn-sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Siguiente <ChevronRight size={16} />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
