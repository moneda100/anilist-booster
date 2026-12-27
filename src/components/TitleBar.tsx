import { useEffect, useState } from "react";
import { Minus, Square, Sparkles, X } from "lucide-react";
import { api } from "../lib/api";

export default function TitleBar() {
  const [stremioOn, setStremioOn] = useState(false);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const status = await api.getStremioStatus();
        if (alive) setStremioOn(status.running);
      } catch {
        /* silencioso */
      }
    };
    check();
    const id = window.setInterval(check, 15000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  return (
    <header className="titlebar" data-tauri-drag-region>
      <div className="titlebar-brand" data-tauri-drag-region>
        <span className="brand-mark">
          <Sparkles size={15} />
        </span>
        <span className="brand-name" data-tauri-drag-region>
          AniList Booster
        </span>
      </div>
      <div className="titlebar-drag" data-tauri-drag-region />
      <div className={`titlebar-status ${stremioOn ? "on" : ""}`} title="Addon local de Stremio">
        <span className="status-dot" />
        {stremioOn ? "Stremio conectado" : "Stremio inactivo"}
      </div>
      <div className="window-controls">
        <button
          className="win-btn"
          onClick={() => api.windowAction("minimize")}
          aria-label="Minimizar"
          title="Minimizar"
        >
          <Minus size={16} />
        </button>
        <button
          className="win-btn"
          onClick={() => api.windowAction("maximize")}
          aria-label="Maximizar"
          title="Maximizar"
        >
          <Square size={13} />
        </button>
        <button
          className="win-btn win-close"
          onClick={() => api.windowAction("close")}
          aria-label="Cerrar a la bandeja"
          title="Cerrar a la bandeja"
        >
          <X size={16} />
        </button>
      </div>
    </header>
  );
}
