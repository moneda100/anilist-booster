import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

interface ToastItem {
  id: number;
  message: string;
  kind: "info" | "success" | "error";
}

export default function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    let counter = 0;
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail as { message: string; kind?: string };
      if (!detail?.message) return;
      const id = ++counter;
      const kind: ToastItem["kind"] =
        detail.kind === "success" || detail.kind === "error" ? detail.kind : "info";
      setItems((prev) => [...prev.slice(-3), { id, message: detail.message, kind }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    };
    window.addEventListener("app:toast", handler);
    return () => window.removeEventListener("app:toast", handler);
  }, []);

  if (items.length === 0) return null;
  return (
    <div className="toaster" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          {t.kind === "success" ? (
            <CheckCircle2 size={18} />
          ) : t.kind === "error" ? (
            <AlertTriangle size={18} />
          ) : (
            <Info size={18} />
          )}
          <span>{t.message}</span>
          <button
            className="toast-close"
            onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
            aria-label="Cerrar aviso"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
