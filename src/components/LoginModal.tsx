import { useEffect, useState } from "react";
import { ExternalLink, KeyRound, LogIn, ShieldCheck } from "lucide-react";
import Modal from "./Modal";
import { api, errText } from "../lib/api";
import type { Viewer } from "../lib/types";

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onLoggedIn: (viewer: Viewer) => void;
  clientId: string;
  onClientIdChange: (value: string) => void;
}

export default function LoginModal({
  open,
  onClose,
  onLoggedIn,
  clientId,
  onClientIdChange,
}: LoginModalProps) {
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setError("");
      setLoading(false);
    }
  }, [open]);

  async function openAuthorization() {
    const cid = clientId.trim();
    if (!cid) {
      setError("Escribe primero tu Client ID de AniList.");
      return;
    }
    setError("");
    try {
      await api.openUrl(
        `https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(cid)}&response_type=token`,
      );
    } catch (e) {
      setError(errText(e));
    }
  }

  async function submitLogin() {
    if (!token.trim()) {
      setError("Pega el token de acceso que te ha mostrado AniList.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const viewer = await api.login(token.trim());
      setToken("");
      onLoggedIn(viewer);
      onClose();
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Conectar con AniList">
      <div className="login-modal">
        <p className="muted">
          AniList Booster usa tu propia aplicación de AniList para iniciar sesión. Solo necesitas
          configurarla una vez.
        </p>

        {error && <div className="alert alert-error">{error}</div>}

        <div className="login-step">
          <div className="step-num">1</div>
          <div className="step-body">
            <h3>Consigue tu Client ID</h3>
            <p className="muted small">
              Entra en <strong>AniList → Ajustes → Desarrollador</strong>, crea una aplicación con la
              URL de redirección <code>https://anilist.co/api/v2/oauth/pin</code> y copia su Client ID.
            </p>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => api.openUrl("https://anilist.co/settings/developer")}
            >
              <ExternalLink size={14} />
              Abrir Ajustes de desarrollador
            </button>
            <label className="field">
              <span>Client ID</span>
              <input
                value={clientId}
                onChange={(e) => onClientIdChange(e.target.value)}
                placeholder="Ej.: 12345"
                inputMode="numeric"
                autoComplete="off"
              />
            </label>
            <button className="btn btn-outline btn-sm" onClick={openAuthorization}>
              <ExternalLink size={14} />
              Abrir autorización en el navegador
            </button>
          </div>
        </div>

        <div className="login-step">
          <div className="step-num">2</div>
          <div className="step-body">
            <h3>Pega el token de acceso</h3>
            <p className="muted small">
              Tras autorizar la aplicación, AniList te mostrará un token. Cópialo y pégalo aquí. Se
              guardará de forma segura en el Administrador de credenciales de Windows.
            </p>
            <label className="field">
              <span>Token de acceso</span>
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Pega aquí el token"
                onKeyDown={(e) => e.key === "Enter" && submitLogin()}
              />
            </label>
            <button className="btn btn-primary" onClick={submitLogin} disabled={loading}>
              {loading ? <ShieldCheck size={16} /> : <KeyRound size={16} />}
              {loading ? "Comprobando token…" : "Iniciar sesión"}
            </button>
          </div>
        </div>

        <div className="login-footer">
          <LogIn size={14} />
          <span>También puedes explorar Descubrir sin iniciar sesión.</span>
        </div>
      </div>
    </Modal>
  );
}
