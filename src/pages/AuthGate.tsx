import { LogIn, ShieldCheck } from "lucide-react";

interface AuthGateProps {
  title: string;
  description: string;
  onLogin: () => void;
}

export default function AuthGate({ title, description, onLogin }: AuthGateProps) {
  return (
    <div className="auth-gate glass fade-in">
      <div className="auth-gate-icon">
        <ShieldCheck size={34} />
      </div>
      <h1>{title}</h1>
      <p>{description}</p>
      <button className="btn btn-primary btn-lg" onClick={onLogin}>
        <LogIn size={18} />
        Iniciar sesión con AniList
      </button>
      <span className="auth-gate-note">
        Tu token se guarda en el Administrador de credenciales de Windows.
      </span>
    </div>
  );
}
