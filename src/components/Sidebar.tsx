import {
  CalendarDays,
  Clapperboard,
  Compass,
  Home,
  ListVideo,
  LogIn,
  LogOut,
  Settings,
  UserRound,
} from "lucide-react";
import type { Viewer } from "../lib/types";

export type RouteName =
  | "inicio"
  | "lista"
  | "calendario"
  | "descubrir"
  | "perfil"
  | "stremio"
  | "ajustes";

interface SidebarProps {
  route: RouteName;
  onNavigate: (route: RouteName) => void;
  viewer?: Viewer | null;
  loggedIn: boolean;
  onLogin: () => void;
  onLogout: () => void;
}

const NAV: { key: RouteName; label: string; icon: typeof Home; requiresAuth?: boolean }[] = [
  { key: "inicio", label: "Inicio", icon: Home, requiresAuth: true },
  { key: "lista", label: "Mi Lista", icon: ListVideo, requiresAuth: true },
  { key: "calendario", label: "Calendario", icon: CalendarDays, requiresAuth: true },
  { key: "descubrir", label: "Descubrir", icon: Compass },
  { key: "perfil", label: "Perfil", icon: UserRound, requiresAuth: true },
  { key: "stremio", label: "Stremio", icon: Clapperboard, requiresAuth: true },
  { key: "ajustes", label: "Ajustes", icon: Settings },
];

export default function Sidebar({
  route,
  onNavigate,
  viewer,
  loggedIn,
  onLogin,
  onLogout,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <nav className="nav">
        <span className="nav-section">Navegación</span>
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = route === item.key;
          return (
            <button
              key={item.key}
              className={`nav-item ${active ? "active" : ""}`}
              onClick={() => onNavigate(item.key)}
              title={item.label}
            >
              <Icon size={18} />
              <span>{item.label}</span>
              {item.requiresAuth && !loggedIn && <span className="nav-lock">•</span>}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        {loggedIn && viewer ? (
          <div className="user-card">
            {viewer.avatar?.large || viewer.avatar?.medium ? (
              <img className="avatar" src={viewer.avatar.large || viewer.avatar.medium || ""} alt="" />
            ) : (
              <span className="avatar avatar-fallback">{viewer.name?.charAt(0)?.toUpperCase() || "U"}</span>
            )}
            <div className="user-meta">
              <span className="user-name">{viewer.name}</span>
              <span className="user-sub">Sesión de AniList</span>
            </div>
            <button className="icon-btn" onClick={onLogout} title="Cerrar sesión" aria-label="Cerrar sesión">
              <LogOut size={16} />
            </button>
          </div>
        ) : (
          <button className="btn btn-primary sidebar-login" onClick={onLogin}>
            <LogIn size={16} />
            Iniciar sesión
          </button>
        )}
        <div className="sidebar-version">AniList Booster 2.0 · Rust</div>
      </div>
    </aside>
  );
}
