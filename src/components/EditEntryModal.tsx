import { useEffect, useState } from "react";
import { Minus, Plus, Save, Trash2 } from "lucide-react";
import Modal from "./Modal";
import { api, errText, toast } from "../lib/api";
import {
  fuzzyToInput,
  inputToFuzzy,
  listStatusLabel,
  mediaTitle,
  scoreText,
} from "../lib/format";
import { perUnitMinutes, remainingItems } from "../lib/planning";
import type { ListEntry, ListStatus, Media } from "../lib/types";

interface EditEntryModalProps {
  open: boolean;
  onClose: () => void;
  media: Media;
  entry?: ListEntry | null;
  onChanged?: () => void;
}

const STATUSES: ListStatus[] = [
  "CURRENT",
  "COMPLETED",
  "PAUSED",
  "DROPPED",
  "PLANNING",
  "REPEATING",
];

export default function EditEntryModal({
  open,
  onClose,
  media,
  entry,
  onChanged,
}: EditEntryModalProps) {
  const kind: "anime" | "manga" = media.type === "MANGA" ? "manga" : "anime";
  const total = kind === "manga" ? media.chapters : media.episodes;
  const [status, setStatus] = useState<ListStatus>("CURRENT");
  const [progress, setProgress] = useState(0);
  const [progressVolumes, setProgressVolumes] = useState(0);
  const [score, setScore] = useState(0);
  const [notes, setNotes] = useState("");
  const [repeat, setRepeat] = useState(0);
  const [isPrivate, setIsPrivate] = useState(false);
  const [startedAt, setStartedAt] = useState("");
  const [completedAt, setCompletedAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setStatus(entry?.status ?? "CURRENT");
    setProgress(entry?.progress ?? 0);
    setProgressVolumes(entry?.progressVolumes ?? 0);
    setScore(entry?.score ?? 0);
    setNotes(entry?.notes ?? "");
    setRepeat(entry?.repeat ?? 0);
    setIsPrivate(Boolean(entry?.private));
    setStartedAt(fuzzyToInput(entry?.startedAt));
    setCompletedAt(fuzzyToInput(entry?.completedAt));
    setError("");
    setConfirmDelete(false);
    setSaving(false);
    setDeleting(false);
  }, [open, entry, media.id]);

  const rem = remainingItems(total, progress);
  const avgMinutes = rem != null ? rem * perUnitMinutes({ kind, progress: 0, duration: media.duration, minutesPerChapter: 5 }) : null;

  async function handleSave() {
    setSaving(true);
    setError("");
    try {
      const input: Record<string, unknown> = {
        mediaId: media.id,
        status,
        progress: Math.max(0, Number(progress) || 0),
        scoreRaw: Math.max(0, Math.min(100, Number(score) || 0)),
        notes,
        repeat: Math.max(0, Number(repeat) || 0),
        private: isPrivate,
      };
      if (kind === "manga") input.progressVolumes = Math.max(0, Number(progressVolumes) || 0);
      const s = inputToFuzzy(startedAt);
      const c = inputToFuzzy(completedAt);
      if (s) input.startedAt = s;
      if (c) input.completedAt = c;
      const saved = await api.saveEntry(input);
      toast("Cambios guardados en AniList", "success");
      onChanged?.();
      onClose();
    } catch (e) {
      setError(errText(e));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!entry?.id) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    setError("");
    try {
      await api.deleteEntry(entry.id);
      toast("Entrada eliminada de tu lista", "success");
      onChanged?.();
      onClose();
    } catch (e) {
      setError(errText(e));
    } finally {
      setDeleting(false);
    }
  }

  function adjustProgress(delta: number) {
    let next = Math.max(0, (Number(progress) || 0) + delta);
    if (total && next > total) next = total;
    setProgress(next);
  }

  return (
    <Modal open={open} onClose={onClose} title={`Editar entrada · ${mediaTitle(media)}`} wide>
      <div className="edit-form">
        {error && <div className="alert alert-error">{error}</div>}
        <div className="form-row">
          <label className="field">
            <span>Estado</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as ListStatus)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {listStatusLabel(s, media.type === "MANGA" ? "MANGA" : "ANIME")}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Nota (0–100)</span>
            <div className="input-with-suffix">
              <input
                type="number"
                min={0}
                max={100}
                value={score}
                onChange={(e) => setScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
              />
              <em>{scoreText(score)}</em>
            </div>
          </label>
        </div>

        <div className="form-row">
          <div className="field">
            <span>{kind === "manga" ? "Capítulos leídos" : "Episodios vistos"}</span>
            <div className="stepper">
              <button type="button" className="icon-btn" onClick={() => adjustProgress(-1)} aria-label="Restar">
                <Minus size={16} />
              </button>
              <input
                type="number"
                min={0}
                max={total ?? undefined}
                value={progress}
                onChange={(e) => setProgress(Math.max(0, Number(e.target.value) || 0))}
              />
              <button type="button" className="icon-btn" onClick={() => adjustProgress(1)} aria-label="Sumar">
                <Plus size={16} />
              </button>
              {total ? <span className="stepper-total">/ {total}</span> : null}
            </div>
            {rem != null && (
              <small className="field-hint">
                {rem === 0
                  ? "¡Completado!"
                  : `Te faltan ${rem} ${kind === "manga" ? "capítulos" : "episodios"}${avgMinutes != null ? ` · ≈ ${Math.floor(avgMinutes / 60)} h ${avgMinutes % 60} min` : ""}`}
              </small>
            )}
          </div>
          {kind === "manga" && (
            <label className="field">
              <span>Tomos leídos</span>
              <input
                type="number"
                min={0}
                max={media.volumes ?? undefined}
                value={progressVolumes}
                onChange={(e) => setProgressVolumes(Math.max(0, Number(e.target.value) || 0))}
              />
              {media.volumes ? <small className="field-hint">de {media.volumes} tomos</small> : null}
            </label>
          )}
          <label className="field">
            <span>Repeticiones</span>
            <input
              type="number"
              min={0}
              value={repeat}
              onChange={(e) => setRepeat(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
        </div>

        <div className="form-row">
          <label className="field">
            <span>Fecha de inicio</span>
            <input type="date" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
          </label>
          <label className="field">
            <span>Fecha de finalización</span>
            <input type="date" value={completedAt} onChange={(e) => setCompletedAt(e.target.value)} />
          </label>
        </div>

        <label className="field">
          <span>Notas personales</span>
          <textarea
            rows={3}
            value={notes}
            placeholder="Escribe tus impresiones, personajes favoritos, etc."
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(e) => setIsPrivate(e.target.checked)}
          />
          <span>Marcar esta entrada como privada en AniList</span>
        </label>

        <div className="modal-actions">
          {entry?.id ? (
            <button
              className={`btn ${confirmDelete ? "btn-danger" : "btn-ghost danger-text"}`}
              onClick={handleDelete}
              disabled={deleting}
            >
              <Trash2 size={15} />
              {deleting ? "Eliminando…" : confirmDelete ? "¿Confirmar eliminación?" : "Eliminar de mi lista"}
            </button>
          ) : (
            <span />
          )}
          <div className="modal-actions-right">
            <button className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
              <Save size={15} />
              {saving ? "Guardando…" : "Guardar cambios"}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
