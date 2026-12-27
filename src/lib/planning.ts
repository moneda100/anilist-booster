export interface PlanOptions {
  kind: "anime" | "manga";
  total?: number | null;
  progress: number;
  duration?: number | null;
  minutesPerChapter?: number;
}

export function remainingItems(total: number | null | undefined, progress: number): number | null {
  if (!total || total <= 0) return null;
  return Math.max(0, total - Math.max(0, progress));
}

export function perUnitMinutes(opts: PlanOptions): number {
  if (opts.kind === "manga") return Math.max(1, opts.minutesPerChapter ?? 5);
  return Math.max(1, opts.duration ?? 24);
}

export function remainingMinutes(opts: PlanOptions): number | null {
  const rem = remainingItems(opts.total, opts.progress);
  if (rem == null) return null;
  return rem * perUnitMinutes(opts);
}

export function totalMinutes(opts: PlanOptions): number | null {
  if (!opts.total || opts.total <= 0) return null;
  return opts.total * perUnitMinutes(opts);
}

/**
 * Calcula la fecha estimada de finalización viendo `dailyMinutes` al día.
 * Devuelve null si no hay tiempo restante o el ritmo es 0.
 */
export function finishDate(
  nowMs: number,
  minutesLeft: number | null,
  dailyMinutes: number,
): Date | null {
  if (minutesLeft == null || minutesLeft <= 0 || dailyMinutes <= 0) return null;
  // El primer tramo se consume hoy; solo se suman días completos adicionales.
  const days = Math.max(0, Math.ceil(minutesLeft / dailyMinutes) - 1);
  return new Date(nowMs + days * 86400000);
}

export function formatMinutesEs(total: number): string {
  const m = Math.max(0, Math.round(total));
  const days = Math.floor(m / 1440);
  const hours = Math.floor((m % 1440) / 60);
  const mins = m % 60;
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  if (hours > 0) return mins > 0 ? `${hours} h ${mins} min` : `${hours} h`;
  return `${mins} min`;
}

export function formatCountdownEs(secondsLeft: number): string {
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
