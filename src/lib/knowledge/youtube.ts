import "server-only";
import { isoDurationToSec } from "./time";
import type { ChannelProfile, VideoItem, VideoPage } from "./types";

/**
 * YouTube Data API v3 (official). The key stays on the server and is sent as a
 * header, so it never appears in URLs or logs. Quota per call: channels.list 1,
 * playlistItems.list 1, videos.list 1 (50 videos per page).
 */
const BASE = (process.env.YOUTUBE_API_BASE_URL || "https://www.googleapis.com/youtube/v3").replace(/\/+$/, "");

export const youtubeConfigured = () => Boolean(process.env.YOUTUBE_API_KEY);

export class YouTubeError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function yt<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new YouTubeError("Falta YOUTUBE_API_KEY en el servidor.", 503);
  const res = await fetch(`${BASE}/${path}?${new URLSearchParams(params)}`, {
    headers: { "x-goog-api-key": key, accept: "application/json" },
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string; errors?: { reason?: string }[] } } & T;
  if (!res.ok) {
    const reason = data.error?.errors?.[0]?.reason ?? "";
    if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") throw new YouTubeError("Se agotó la cuota diaria de la API de YouTube. Inténtalo mañana.", 429);
    if (reason === "keyInvalid" || res.status === 400 && /api key/i.test(data.error?.message ?? "")) throw new YouTubeError("La clave YOUTUBE_API_KEY no es válida.", 502);
    if (reason === "accessNotConfigured" || reason === "forbidden") throw new YouTubeError("La YouTube Data API v3 no está activada para esta clave.", 502);
    if (res.status === 404 || reason === "playlistNotFound") throw new YouTubeError("YouTube no encontró ese recurso.", 404);
    throw new YouTubeError(`YouTube respondió ${res.status}.`, 502);
  }
  return data;
}

export type Thumbs = Record<string, { url: string; width?: number; height?: number } | undefined>;
export const bestThumb = (t: Thumbs | undefined, order = ["maxres", "standard", "high", "medium", "default"]) => {
  for (const k of order) if (t?.[k]?.url) return t[k]!.url;
  return null;
};

/** Accepts @handle, a channel URL (/@handle, /channel/UC…) or a UC… id. */
export function parseChannelInput(raw: string): { handle: string } | { id: string } | null {
  const v = raw.trim();
  if (!v) return null;
  let path = v;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (/(^|\.)youtube\.com$/i.test(u.hostname) || /^youtu\.be$/i.test(u.hostname)) path = decodeURIComponent(u.pathname);
  } catch {
    /* not a URL */
  }
  let m = /(?:^|\/)(@[\w.\-·]{3,100})/.exec(path);
  if (m) return { handle: m[1] };
  m = /(?:^|\/channel\/)(UC[\w-]{22})(?:$|\/)/.exec(path);
  if (m) return { id: m[1] };
  if (/^[\w.\-]{3,100}$/.test(v) && !v.includes("/")) return { handle: `@${v}` };
  return null;
}

interface ChannelsResponse {
  items?: {
    id: string;
    snippet: { title: string; description: string; customUrl?: string; publishedAt?: string; thumbnails?: Thumbs };
    statistics?: { subscriberCount?: string; hiddenSubscriberCount?: boolean; videoCount?: string };
    brandingSettings?: { image?: { bannerExternalUrl?: string } };
    contentDetails?: { relatedPlaylists?: { uploads?: string } };
  }[];
}

export async function getChannel(input: string): Promise<ChannelProfile> {
  const q = parseChannelInput(input);
  if (!q) throw new YouTubeError("Escribe un @usuario, la URL del canal o su ID (UC…).", 400);
  const data = await yt<ChannelsResponse>("channels", {
    part: "snippet,statistics,brandingSettings,contentDetails",
    ...("handle" in q ? { forHandle: q.handle } : { id: q.id }),
  });
  const c = data.items?.[0];
  if (!c) throw new YouTubeError("No existe ningún canal con ese nombre o ID.", 404);
  const uploads = c.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) throw new YouTubeError("El canal no tiene lista de subidas pública.", 404);
  const handle = c.snippet.customUrl ? (c.snippet.customUrl.startsWith("@") ? c.snippet.customUrl : `@${c.snippet.customUrl}`) : null;
  const banner = c.brandingSettings?.image?.bannerExternalUrl ?? null;
  return {
    id: c.id,
    title: c.snippet.title,
    handle,
    description: c.snippet.description ?? "",
    avatarUrl: bestThumb(c.snippet.thumbnails, ["high", "medium", "default"]),
    // original banner URL from the API (the client asks the CDN for a wide crop, falling back to this)
    bannerUrl: banner,
    subscriberCount: c.statistics?.hiddenSubscriberCount || c.statistics?.subscriberCount == null ? null : Number(c.statistics.subscriberCount),
    videoCount: c.statistics?.videoCount == null ? null : Number(c.statistics.videoCount),
    uploadsPlaylistId: uploads,
    url: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${c.id}`,
    publishedAt: c.snippet.publishedAt ?? null,
  };
}

interface PlaylistItemsResponse {
  nextPageToken?: string;
  pageInfo?: { totalResults?: number };
  items?: { contentDetails?: { videoId?: string } }[];
}
interface VideosResponse {
  items?: {
    id: string;
    snippet: { channelId: string; channelTitle: string; title: string; description: string; publishedAt: string; thumbnails?: Thumbs; liveBroadcastContent?: string };
    contentDetails?: { duration?: string };
    status?: { privacyStatus?: string; uploadStatus?: string };
  }[];
}

/** Full details for up to 50 videos. Private, deleted or unprocessed videos are dropped, never guessed. */
export async function getVideos(ids: string[]): Promise<VideoItem[]> {
  if (!ids.length) return [];
  const data = await yt<VideosResponse>("videos", { part: "snippet,contentDetails,status", id: ids.slice(0, 50).join(","), maxResults: "50" });
  return (data.items ?? [])
    .filter((v) => v.status?.privacyStatus === "public" && (!v.status.uploadStatus || v.status.uploadStatus === "processed"))
    .map((v) => ({
      id: v.id,
      channelId: v.snippet.channelId,
      channelTitle: v.snippet.channelTitle,
      title: v.snippet.title,
      description: (v.snippet.description ?? "").slice(0, 5000),
      publishedAt: v.snippet.publishedAt,
      thumbnailUrl: bestThumb(v.snippet.thumbnails, ["maxres", "standard", "high", "medium", "default"]),
      durationSec: isoDurationToSec(v.contentDetails?.duration),
      url: `https://www.youtube.com/watch?v=${v.id}`,
      live: v.snippet.liveBroadcastContent === "upcoming" ? "upcoming" : v.snippet.liveBroadcastContent === "live" ? "live" : "none",
    }));
}

/** One page (50) of the uploads playlist with full video details. The client walks every page. */
export async function getUploadsPage(playlistId: string, pageToken?: string | null): Promise<VideoPage> {
  const page = await yt<PlaylistItemsResponse>("playlistItems", {
    part: "contentDetails",
    playlistId,
    maxResults: "50",
    ...(pageToken ? { pageToken } : {}),
  });
  const ids = (page.items ?? []).map((i) => i.contentDetails?.videoId).filter((x): x is string => !!x);
  const videos = await getVideos(ids);
  return {
    videos,
    skipped: ids.length - videos.length,
    nextPageToken: page.nextPageToken ?? null,
    totalResults: page.pageInfo?.totalResults ?? null,
  };
}
