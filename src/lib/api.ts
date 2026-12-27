import { invoke } from "@tauri-apps/api/core";
import type {
  ListEntry,
  MappingInfo,
  MediaDetailsResponse,
  MediaPage,
  MediaType,
  ScheduleItem,
  Session,
  Settings,
  StremioStatus,
  Viewer,
} from "./types";

export async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  return invoke<T>(cmd, args);
}

export function errText(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  try {
    return JSON.stringify(e);
  } catch {
    return "Ha ocurrido un error inesperado.";
  }
}

export function toast(message: string, kind: "info" | "success" | "error" = "info") {
  window.dispatchEvent(new CustomEvent("app:toast", { detail: { message, kind } }));
}

export const api = {
  getSession: () => call<Session>("get_session"),
  login: (token: string) => call<Viewer>("login", { token }),
  logout: () => call<boolean>("logout"),
  getViewer: (refresh = false) => call<Viewer>("get_viewer", { refresh }),
  getUserList: (listType: MediaType, refresh = false) =>
    call<ListEntry[]>("get_user_list", { listType, refresh }),
  searchMedia: (params: Record<string, unknown>) =>
    call<MediaPage>("search_media", { params }),
  getMediaDetails: (mediaId: number, refresh = false) =>
    call<MediaDetailsResponse>("get_media_details", { mediaId, refresh }),
  saveEntry: (input: Record<string, unknown>) =>
    call<ListEntry>("save_entry", { input }),
  deleteEntry: (entryId: number) => call<boolean>("delete_entry", { entryId }),
  toggleFavourite: (mediaId: number, mediaType: string) =>
    call<unknown>("toggle_favourite", { mediaId, mediaType }),
  getAiringSchedule: (days: number, onlyWatching: boolean, refresh = false) =>
    call<ScheduleItem[]>("get_airing_schedule", { days, onlyWatching, refresh }),
  getSettings: () => call<Settings>("get_settings"),
  saveSetting: (key: string, value: unknown) =>
    call<boolean>("save_setting", { key, value }),
  getStremioStatus: () => call<StremioStatus>("get_stremio_status"),
  refreshMapping: () =>
    call<{ count: number; inserted: number; updated_at: number }>("refresh_mapping"),
  getMappingForMedia: (anilistId: number) =>
    call<MappingInfo>("get_mapping_for_media", { anilistId }),
  setManualMapping: (
    anilistId: number,
    imdbId: string,
    stremioType: string,
    title?: string,
  ) =>
    call<unknown>("set_manual_mapping", {
      anilistId,
      imdbId,
      stremioType,
      title: title ?? null,
    }),
  launchStremio: (anilistId: number, episode?: number) => {
    const args: Record<string, unknown> = { anilistId };
    if (episode !== undefined) args.episode = episode;
    return call<{ url: string; imdb_id: string; stremio_type: string; episode: number }>(
      "launch_stremio",
      args,
    );
  },
  openUrl: (url: string) => call<boolean>("open_url", { url }),
  openDataFolder: () => call<boolean>("open_data_folder"),
  windowAction: (action: "minimize" | "maximize" | "close" | "quit") =>
    call<boolean>("window_action", { action }),
  clearCache: () => call<boolean>("clear_cache"),
  testNotification: () => call<boolean>("test_notification"),
  getAppInfo: () => call<{ version: string; data_dir: string }>("get_app_info"),
  exportAiringIcs: (days: number) =>
    call<{ path: string; count: number }>("export_airing_ics", { days }),
};
