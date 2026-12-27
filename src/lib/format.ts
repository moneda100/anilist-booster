import type { FuzzyDate, ListStatus, Media, MediaType } from "./types";

export function mediaTitle(m?: Media | null): string {
  if (!m) return "Sin título";
  const t = m.title;
  return (
    t?.userPreferred?.trim() ||
    t?.romaji?.trim() ||
    t?.english?.trim() ||
    t?.native?.trim() ||
    "Sin título"
  );
}

export function mediaSubtitle(m?: Media | null): string {
  if (!m) return "";
  const main = mediaTitle(m);
  const eng = m.title?.english?.trim();
  const nat = m.title?.native?.trim();
  if (eng && eng !== main) return eng;
  if (nat && nat !== main) return nat;
  return "";
}

export function coverUrl(m?: Media | null, size: "card" | "detail" = "card"): string {
  const c = m?.coverImage;
  if (size === "detail") return c?.extraLarge || c?.large || c?.medium || "";
  return c?.large || c?.extraLarge || c?.medium || "";
}

export const LIST_STATUS_LABELS: Record<ListStatus, string> = {
  CURRENT: "Viendo",
  COMPLETED: "Completado",
  PAUSED: "Pausado",
  DROPPED: "Abandonado",
  PLANNING: "Planeado",
  REPEATING: "Repitiendo",
};

export function listStatusLabel(status?: string | null, type?: MediaType | string): string {
  if (!status) return "Sin estado";
  const isManga = type === "MANGA" || type === "MANGA_ENTRY";
  if (isManga) {
    if (status === "CURRENT") return "Leyendo";
    if (status === "REPEATING") return "Reyendo";
  }
  return LIST_STATUS_LABELS[status as ListStatus] ?? status;
}

export const LIST_STATUSES: ListStatus[] = [
  "CURRENT",
  "COMPLETED",
  "PAUSED",
  "DROPPED",
  "PLANNING",
  "REPEATING",
];

export function mediaStatusLabel(status?: string | null): string {
  switch (status) {
    case "FINISHED":
      return "Finalizado";
    case "RELEASING":
      return "En emisión";
    case "NOT_YET_RELEASED":
      return "Próximamente";
    case "CANCELLED":
      return "Cancelado";
    case "HIATUS":
      return "En pausa";
    default:
      return status ? status.replace(/_/g, " ") : "—";
  }
}

export function formatLabel(format?: string | null): string {
  const map: Record<string, string> = {
    TV: "Serie de TV",
    TV_SHORT: "Serie corta",
    MOVIE: "Película",
    SPECIAL: "Especial",
    OVA: "OVA",
    ONA: "ONA",
    MUSIC: "Vídeo musical",
    MANGA: "Manga",
    NOVEL: "Novela ligera",
    ONE_SHOT: "One-shot",
  };
  return format ? map[format] ?? format : "—";
}

export function seasonLabel(season?: string | null): string {
  const map: Record<string, string> = {
    WINTER: "Invierno",
    SPRING: "Primavera",
    SUMMER: "Verano",
    FALL: "Otoño",
  };
  return season ? map[season] ?? season : "";
}

export function sourceLabel(source?: string | null): string {
  const map: Record<string, string> = {
    ORIGINAL: "Original",
    MANGA: "Manga",
    LIGHT_NOVEL: "Novela ligera",
    VISUAL_NOVEL: "Novela visual",
    VIDEO_GAME: "Videojuego",
    NOVEL: "Novela",
    ANIME: "Anime",
    WEB_NOVEL: "Novela web",
    MUSIC: "Música",
    OTHER: "Otro",
  };
  return source ? map[source] ?? source : "—";
}

export function scoreText(score?: number | null): string {
  if (score == null || score <= 0) return "—";
  return `${Math.round(score)}/100`;
}

export function averageScoreText(score?: number | null): string {
  if (score == null || score <= 0) return "—";
  return `★ ${(score / 10).toFixed(1)}`;
}

export function userScoreToRaw(value: number | string | null | undefined): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

export function formatMinutes(totalMinutes: number): string {
  const m = Math.max(0, Math.round(totalMinutes));
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  if (hours > 0) return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
  return `${mins} min`;
}

const dtfDay = new Intl.DateTimeFormat("es-ES", { weekday: "short", day: "numeric", month: "short" });
const dtfTime = new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit" });
const dtfFull = new Intl.DateTimeFormat("es-ES", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const dtfLongDay = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" });

export function formatDay(tsSeconds: number): string {
  return dtfDay.format(new Date(tsSeconds * 1000)).replace(".", "");
}

export function formatTime(tsSeconds: number): string {
  return dtfTime.format(new Date(tsSeconds * 1000));
}

export function formatDateLong(tsMs: number): string {
  return dtfFull.format(new Date(tsMs));
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function dayKey(tsSeconds: number): string {
  const d = new Date(tsSeconds * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function dayHeader(tsSeconds: number, now = new Date()): string {
  const d = startOfDay(new Date(tsSeconds * 1000));
  const today = startOfDay(now);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  const label = dtfLongDay.format(new Date(tsSeconds * 1000));
  const cap = label.charAt(0).toUpperCase() + label.slice(1);
  if (diff === 0) return `Hoy · ${cap}`;
  if (diff === 1) return `Mañana · ${cap}`;
  if (diff === -1) return `Ayer · ${cap}`;
  return cap;
}

export function formatCountdown(secondsLeft: number): string {
  if (secondsLeft <= 0) return "Ahora";
  const s = Math.floor(secondsLeft);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d} d ${h} h ${m} min`;
  if (h > 0) return `${h} h ${m} min ${sec} s`;
  if (m > 0) return `${m} min ${sec} s`;
  return `${sec} s`;
}

export function relativeTime(tsSeconds: number, nowMs = Date.now()): string {
  if (!tsSeconds) return "";
  const diff = Math.max(0, Math.floor(nowMs / 1000) - tsSeconds);
  if (diff < 60) return "hace unos segundos";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 30) return `hace ${Math.floor(diff / 86400)} d`;
  return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" }).format(
    new Date(tsSeconds * 1000),
  );
}

export function fuzzyDateText(d?: FuzzyDate | null): string {
  if (!d?.year) return "—";
  if (d.month && d.day) {
    return new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(
      new Date(d.year, d.month - 1, d.day),
    );
  }
  if (d.month) {
    return new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(
      new Date(d.year, d.month - 1, 1),
    );
  }
  return String(d.year);
}

export function fuzzyToInput(d?: FuzzyDate | null): string {
  if (!d?.year) return "";
  const m = String(d.month ?? 1).padStart(2, "0");
  const day = String(d.day ?? 1).padStart(2, "0");
  return `${d.year}-${m}-${day}`;
}

export function inputToFuzzy(value: string): FuzzyDate | undefined {
  if (!value) return undefined;
  const parts = value.split("-").map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return undefined;
  return { year: parts[0], month: parts[1], day: parts[2] };
}

export function currentSeason(now = new Date()): { season: string; year: number } {
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  let season = "WINTER";
  if (month >= 4 && month <= 6) season = "SPRING";
  else if (month >= 7 && month <= 9) season = "SUMMER";
  else if (month >= 10) season = "FALL";
  return { season, year };
}

export function nextSeason(season: string, year: number): { season: string; year: number } {
  switch (season) {
    case "WINTER":
      return { season: "SPRING", year };
    case "SPRING":
      return { season: "SUMMER", year };
    case "SUMMER":
      return { season: "FALL", year };
    default:
      return { season: "WINTER", year: year + 1 };
  }
}

export function prevSeason(season: string, year: number): { season: string; year: number } {
  switch (season) {
    case "WINTER":
      return { season: "FALL", year: year - 1 };
    case "SPRING":
      return { season: "WINTER", year };
    case "SUMMER":
      return { season: "SPRING", year };
    default:
      return { season: "SUMMER", year };
  }
}

export function initials(name?: string | null): string {
  if (!name) return "?";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
}

export function stripAnilistUrl(url?: string | null): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
