export type MediaType = "ANIME" | "MANGA";
export type ListStatus =
  | "CURRENT"
  | "COMPLETED"
  | "PAUSED"
  | "DROPPED"
  | "PLANNING"
  | "REPEATING";

export interface FuzzyDate {
  year?: number | null;
  month?: number | null;
  day?: number | null;
}

export interface MediaTitle {
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
  userPreferred?: string | null;
}

export interface CoverImage {
  extraLarge?: string | null;
  large?: string | null;
  medium?: string | null;
  color?: string | null;
}

export interface AiringEpisode {
  airingAt: number;
  timeUntilAiring?: number;
  episode: number;
}

export interface MediaTag {
  id: number;
  name: string;
  rank?: number | null;
  isMediaSpoiler?: boolean | null;
}

export interface ExternalLink {
  id: number;
  url: string;
  site: string;
  type?: string;
  language?: string | null;
}

export interface Media {
  id: number;
  type?: string | null;
  title?: MediaTitle | null;
  coverImage?: CoverImage | null;
  bannerImage?: string | null;
  description?: string | null;
  format?: string | null;
  status?: string | null;
  episodes?: number | null;
  chapters?: number | null;
  volumes?: number | null;
  duration?: number | null;
  averageScore?: number | null;
  meanScore?: number | null;
  popularity?: number | null;
  favourites?: number | null;
  genres?: string[] | null;
  tags?: MediaTag[] | null;
  isAdult?: boolean | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: FuzzyDate | null;
  endDate?: FuzzyDate | null;
  source?: string | null;
  countryOfOrigin?: string | null;
  synonyms?: string[] | null;
  siteUrl?: string | null;
  isFavourite?: boolean | null;
  trailer?: { id?: string | null; site?: string | null; thumbnail?: string | null } | null;
  studios?: { nodes?: { id: number; name: string }[] | null } | null;
  nextAiringEpisode?: AiringEpisode | null;
  externalLinks?: ExternalLink[] | null;
  streamingEpisodes?: { title?: string | null; url?: string | null; site?: string | null; thumbnail?: string | null }[] | null;
  relations?: {
    edges?: { relationType?: string | null; node?: Media | null }[] | null;
  } | null;
  recommendations?: {
    nodes?: { rating?: number | null; mediaRecommendation?: Media | null }[] | null;
  } | null;
  mediaListEntry?: ListEntry | null;
}

export interface ListEntry {
  id: number;
  status: ListStatus;
  progress: number;
  progressVolumes?: number | null;
  score?: number | null;
  notes?: string | null;
  repeat?: number | null;
  private?: boolean | null;
  updatedAt?: number | null;
  startedAt?: FuzzyDate | null;
  completedAt?: FuzzyDate | null;
  media?: Media | null;
}

export interface GenreStat {
  genre: string;
  count: number;
  minutesWatched?: number | null;
}

export interface ViewerStatsBlock {
  count?: number | null;
  meanScore?: number | null;
  minutesWatched?: number | null;
  episodesWatched?: number | null;
  chaptersRead?: number | null;
  volumesRead?: number | null;
  genres?: GenreStat[] | null;
  formats?: { format?: string | null; count?: number | null }[] | null;
  statuses?: { status?: string | null; count?: number | null }[] | null;
  scores?: { score?: number | null; count?: number | null }[] | null;
}

export interface FavouriteMedia {
  id: number;
  title?: MediaTitle | null;
  coverImage?: CoverImage | null;
}

export interface Viewer {
  id: number;
  name: string;
  avatar?: { large?: string | null; medium?: string | null } | null;
  bannerImage?: string | null;
  mediaListOptions?: { scoreFormat?: string | null } | null;
  statistics?: {
    anime?: ViewerStatsBlock | null;
    manga?: ViewerStatsBlock | null;
  } | null;
  favourites?: {
    anime?: { nodes?: FavouriteMedia[] | null } | null;
    manga?: { nodes?: FavouriteMedia[] | null } | null;
  } | null;
}

export interface Session {
  logged_in: boolean;
  viewer?: Viewer;
  error?: string;
}

export interface Synopsis {
  text: string;
  original: string;
  translated: boolean;
  provider: string;
}

export interface MediaDetailsResponse {
  media: Media;
  synopsis: Synopsis;
}

export interface PageInfo {
  total?: number;
  currentPage?: number;
  lastPage?: number;
  hasNextPage?: boolean;
}

export interface MediaPage {
  pageInfo?: PageInfo;
  media?: Media[];
}

export interface ScheduleItem {
  id: number;
  airingAt: number;
  timeUntilAiring: number;
  episode: number;
  mediaId: number;
  media: Media;
}

export interface StremioActivity {
  id: number;
  created_at: number;
  action?: string | null;
  imdb_id?: string | null;
  video_id?: string | null;
  anilist_id?: number | null;
  title?: string | null;
  episode?: number | null;
  progress?: number | null;
  current_time?: number | null;
  duration?: number | null;
  result?: string | null;
}

export interface StremioStatus {
  running: boolean;
  port: number;
  addon_url: string;
  mapping: {
    count: number;
    updated_at?: number | null;
    needs_update?: boolean;
  };
  active_launch?: {
    anilist_id: number;
    imdb_id: string;
    title: string;
    expires_at: number;
  } | null;
  activity: StremioActivity[];
}

export interface MappingInfo {
  mapped: boolean;
  imdb_id?: string;
  stremio_type?: string;
  title?: string | null;
}

export interface Settings {
  theme: string;
  glass_enabled: boolean;
  glass_blur: number;
  background_art: boolean;
  animations: boolean;
  client_id: string;
  notifications_enabled: boolean;
  notify_before_minutes: number;
  close_to_tray: boolean;
  synopsis_auto_translate: boolean;
  stremio_auto_update: boolean;
  stremio_threshold: number;
  stremio_mark_completed: boolean;
  stremio_mark_watching: boolean;
  manga_minutes_per_chapter: number;
  stremio_sync_to_anilist: boolean;
  [key: string]: any;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: "nocturno",
  glass_enabled: true,
  glass_blur: 22,
  background_art: true,
  animations: true,
  client_id: "",
  notifications_enabled: true,
  notify_before_minutes: 30,
  close_to_tray: true,
  synopsis_auto_translate: true,
  stremio_auto_update: true,
  stremio_threshold: 85,
  stremio_mark_completed: true,
  stremio_mark_watching: true,
  manga_minutes_per_chapter: 5,
  stremio_sync_to_anilist: true,
};
