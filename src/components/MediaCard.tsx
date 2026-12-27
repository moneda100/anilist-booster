import { useEffect, useState } from "react";
import { averageScoreText, coverUrl, formatLabel, mediaTitle } from "../lib/format";
import type { ListEntry, Media } from "../lib/types";

interface MediaCardProps {
  media: Media;
  entry?: ListEntry | null;
  onOpen: (id: number) => void;
}

function nowSec() {
  return Math.floor(Date.now() / 1000);
}

export default function MediaCard({ media, entry, onOpen }: MediaCardProps) {
  const [imgError, setImgError] = useState(false);
  const [tick, setTick] = useState(nowSec());
  const cover = coverUrl(media);
  const title = mediaTitle(media);
  const total = media.episodes || media.chapters;
  const next = media.nextAiringEpisode;

  useEffect(() => {
    if (!next) return;
    const id = window.setInterval(() => setTick(nowSec()), 30000);
    return () => window.clearInterval(id);
  }, [next]);

  const remaining = next ? next.airingAt - tick : 0;

  return (
    <button className="media-card glass-hover" onClick={() => onOpen(media.id)} title={title}>
      <div className="media-cover">
        {cover && !imgError ? (
          <img src={cover} alt={title} loading="lazy" onError={() => setImgError(true)} />
        ) : (
          <div className="cover-fallback">
            <span>{title.slice(0, 1)}</span>
          </div>
        )}
        {media.averageScore ? (
          <span className="cover-score">{averageScoreText(media.averageScore)}</span>
        ) : null}
        {next ? (
          <span className={`cover-airing ${remaining <= 0 ? "live" : ""}`}>
            {remaining <= 0
              ? `Ep. ${next.episode} ya emitido`
              : `Ep. ${next.episode} · ${remaining >= 86400 ? `${Math.floor(remaining / 86400)} d` : `${Math.floor(remaining / 3600)} h`}`}
          </span>
        ) : null}
      </div>
      <div className="media-info">
        <span className="media-title">{title}</span>
        <span className="media-meta">
          {formatLabel(media.format)}
          {total ? ` · ${total} ${media.type === "MANGA" ? "cap." : "eps."}` : ""}
        </span>
        {entry ? (
          <>
            <span className="media-meta">
              {entry.status === "COMPLETED"
                ? "Completado"
                : `Progreso: ${entry.progress}${total ? ` / ${total}` : ""}`}
            </span>
            {total ? (
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.min(100, (entry.progress / total) * 100)}%` }}
                />
              </div>
            ) : null}
          </>
        ) : media.genres?.length ? (
          <span className="media-meta">{media.genres.slice(0, 2).join(" · ")}</span>
        ) : null}
      </div>
    </button>
  );
}
