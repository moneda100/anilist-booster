import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Sparkles } from "lucide-react";
import Sidebar, { type RouteName } from "./components/Sidebar";
import TitleBar from "./components/TitleBar";
import Toaster from "./components/Toaster";
import LoginModal from "./components/LoginModal";
import AuthGate from "./pages/AuthGate";
import Inicio from "./pages/Inicio";
import MiLista from "./pages/MiLista";
import Calendario from "./pages/Calendario";
import Descubrir from "./pages/Descubrir";
import Perfil from "./pages/Perfil";
import Stremio from "./pages/Stremio";
import Ajustes from "./pages/Ajustes";
import Detalle from "./pages/Detalle";
import { api, errText, toast } from "./lib/api";
import { DEFAULT_SETTINGS, type Settings, type Viewer } from "./lib/types";

interface StremioProgressEvent {
  anilist_id: number;
  title: string;
  episode?: number | null;
  result: string;
  progress?: number;
}

const AUTH_ROUTES: RouteName[] = ["inicio", "lista", "calendario", "perfil", "stremio"];

const ROUTE_COPY: Record<string, { title: string; description: string }> = {
  inicio: {
    title: "Tu panel de anime y manga",
    description:
      "Inicia sesión con tu cuenta de AniList para ver qué estás viendo, continuar episodios y recibir avisos de estrenos.",
  },
  lista: {
    title: "Tu lista de AniList",
    description:
      "Conecta tu cuenta para gestionar tu lista de anime y manga: progreso, notas, estados y fechas.",
  },
  calendario: {
    title: "Calendario de estrenos y planificador",
    description:
      "Inicia sesión para ver los próximos episodios de tus animes en curso y planificar tus maratones.",
  },
  perfil: {
    title: "Tus estadísticas de AniList",
    description:
      "Inicia sesión para consultar tus estadísticas, géneros favoritos y títulos favoritos.",
  },
  stremio: {
    title: "Sincroniza Stremio con AniList",
    description:
      "Inicia sesión para activar el guardado automático de tu progreso de Stremio en AniList.",
  },
};

export default function App() {
  const [booting, setBooting] = useState(true);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [route, setRoute] = useState<RouteName>("descubrir");
  const [detailId, setDetailId] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [loginOpen, setLoginOpen] = useState(false);
  const [backdrop, setBackdrop] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const bump = useCallback(() => setTick((t) => t + 1), []);

  // Carga inicial: ajustes + sesión
  useEffect(() => {
    let alive = true;
    (async () => {
      let loaded: Settings = DEFAULT_SETTINGS;
      try {
        const s = await api.getSettings();
        loaded = { ...DEFAULT_SETTINGS, ...(s || {}) };
      } catch {
        /* usar valores por defecto */
      }
      if (alive) setSettings(loaded);
      try {
        const session = await api.getSession();
        if (!alive) return;
        if (session.logged_in && session.viewer) {
          setViewer(session.viewer);
          setLoggedIn(true);
          setRoute("inicio");
        } else if (session.error) {
          toast(`Sesión no válida: ${session.error}`, "error");
        }
      } catch {
        if (alive) setLoggedIn(false);
      } finally {
        if (alive) setBooting(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Aplicar tema / efectos al documento
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme || "nocturno";
    root.dataset.glass = settings.glass_enabled ? "on" : "off";
    root.dataset.animations = settings.animations ? "on" : "off";
    root.style.setProperty("--glass-blur", `${Math.max(0, settings.glass_blur ?? 22)}px`);
  }, [settings.theme, settings.glass_enabled, settings.glass_blur, settings.animations]);

  // Backdrop ambiental: arte del detalle o banner del perfil
  useEffect(() => {
    if (!settings.background_art) return;
    if (detailId != null) return;
    if (viewer?.bannerImage) setBackdrop(viewer.bannerImage);
  }, [viewer, detailId, settings.background_art]);

  // Eventos del addon de Stremio
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<StremioProgressEvent>("stremio-progress", (event) => {
      const p = event.payload;
      if (!p) return;
      const ep = p.episode ? ` · Ep. ${p.episode}` : "";
      const ok = p.result.startsWith("Sincronizado");
      toast(`${p.title}${ep}: ${p.result}`, ok ? "success" : "info");
      bump();
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, [bump]);

  const updateSetting = useCallback(
    <K extends keyof Settings>(key: K, value: Settings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
      api.saveSetting(String(key), value).catch((e) => toast(errText(e), "error"));
    },
    [],
  );

  function navigate(next: RouteName) {
    setDetailId(null);
    setRoute(next);
    scrollRef.current?.scrollTo({ top: 0 });
  }

  function openDetail(id: number) {
    setDetailId(id);
    scrollRef.current?.scrollTo({ top: 0 });
  }

  function openLogin() {
    setLoginOpen(true);
  }

  function handleLoggedIn(v: Viewer) {
    setViewer(v);
    setLoggedIn(true);
    setLoginOpen(false);
    setDetailId(null);
    setRoute("inicio");
    bump();
    toast(`Bienvenido, ${v.name}`, "success");
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      /* seguimos cerrando la sesión local */
    }
    setViewer(null);
    setLoggedIn(false);
    setBackdrop("");
    setDetailId(null);
    setRoute("descubrir");
    bump();
    toast("Sesión cerrada", "info");
  }

  function handleViewerUpdated(v: Viewer) {
    setViewer(v);
    bump();
  }

  const backdropUrl = useMemo(() => {
    if (!settings.background_art) return "";
    return backdrop;
  }, [backdrop, settings.background_art]);

  if (booting) {
    return (
      <div className="app-root booting">
        <TitleBar />
        <div className="boot-screen">
          <div className="boot-logo">
            <Sparkles size={34} />
          </div>
          <h1>AniList Booster</h1>
          <p>Cargando tu experiencia…</p>
          <div className="spinner" />
        </div>
      </div>
    );
  }

  const needsAuth = AUTH_ROUTES.includes(route) && !loggedIn;

  return (
    <div className="app-root">
      <div
        className={`app-backdrop ${backdropUrl ? "visible" : ""}`}
        style={backdropUrl ? { backgroundImage: `url("${backdropUrl.replace(/"/g, "%22")}")` } : undefined}
      />
      <div className="app-backdrop-shade" />
      <TitleBar />
      <div className="app-shell">
        <Sidebar
          route={route}
          onNavigate={navigate}
          viewer={viewer}
          loggedIn={loggedIn}
          onLogin={openLogin}
          onLogout={handleLogout}
        />
        <main className="app-main" ref={scrollRef}>
          {detailId != null ? (
            <Detalle
              mediaId={detailId}
              loggedIn={loggedIn}
              settings={settings}
              tick={tick}
              onBack={() => {
                setDetailId(null);
                setBackdrop("");
              }}
              onOpenDetail={openDetail}
              onOpenLogin={openLogin}
              onDataChanged={bump}
              onBackdrop={(url) => setBackdrop(url)}
            />
          ) : needsAuth ? (
            <AuthGate
              title={ROUTE_COPY[route]?.title ?? "Inicia sesión"}
              description={ROUTE_COPY[route]?.description ?? "Conecta tu cuenta de AniList para continuar."}
              onLogin={openLogin}
            />
          ) : route === "inicio" ? (
            <Inicio
              viewer={viewer}
              settings={settings}
              tick={tick}
              onOpenDetail={openDetail}
              onOpenLogin={openLogin}
              onNavigate={navigate}
              onDataChanged={bump}
            />
          ) : route === "lista" ? (
            <MiLista tick={tick} onOpenDetail={openDetail} onDataChanged={bump} />
          ) : route === "calendario" ? (
            <Calendario
              loggedIn={loggedIn}
              settings={settings}
              tick={tick}
              onOpenDetail={openDetail}
              onOpenLogin={openLogin}
            />
          ) : route === "descubrir" ? (
            <Descubrir onOpenDetail={openDetail} />
          ) : route === "perfil" ? (
            <Perfil
              viewer={viewer}
              onViewerUpdated={handleViewerUpdated}
              onOpenDetail={openDetail}
            />
          ) : route === "stremio" ? (
            <Stremio
              settings={settings}
              tick={tick}
              onSettingChange={updateSetting}
              onOpenLogin={openLogin}
            />
          ) : (
            <Ajustes
              settings={settings}
              viewer={viewer}
              loggedIn={loggedIn}
              tick={tick}
              onSettingChange={updateSetting}
              onOpenLogin={openLogin}
              onLogout={handleLogout}
              onViewerUpdated={handleViewerUpdated}
            />
          )}
        </main>
      </div>
      <LoginModal
        open={loginOpen}
        onClose={() => setLoginOpen(false)}
        onLoggedIn={handleLoggedIn}
        clientId={settings.client_id || ""}
        onClientIdChange={(value) => updateSetting("client_id", value)}
      />
      <Toaster />
    </div>
  );
}
