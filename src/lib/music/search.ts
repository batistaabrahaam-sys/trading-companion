import "server-only";
import { bestThumb, yt, type Thumbs } from "@/lib/knowledge/youtube";
import { isoDurationToSec } from "@/lib/knowledge/time";
import type { MusicTrack } from "@/types/domain";

/**
 * Music search through the official YouTube Data API v3.
 * Quota: search.list costs 100 units, videos.list 1 — results are cached per
 * query on the server, and the client debounces and caches too.
 * Only embeddable, public, processed videos are returned: those are the ones the
 * IFrame player is allowed to play.
 */

export type SearchScope = "music" | "all";

interface SearchResponse {
  items?: { id?: { videoId?: string } }[];
}
interface VideosResponse {
  items?: {
    id: string;
    snippet: { title: string; channelTitle: string; thumbnails?: Thumbs; liveBroadcastContent?: string };
    contentDetails?: { duration?: string };
    status?: { privacyStatus?: string; uploadStatus?: string; embeddable?: boolean };
  }[];
}

const TTL = 6 * 60 * 60 * 1000;
const MAX_ENTRIES = 300;
const cache = new Map<string, { at: number; tracks: MusicTrack[] }>();

/** Normalises the query the same way for the cache key and the API call. */
export const normalizeQuery = (q: string) => q.normalize("NFKC").replace(/\s+/g, " ").trim().slice(0, 100);

export async function searchMusic(rawQuery: string, scope: SearchScope): Promise<{ tracks: MusicTrack[]; cached: boolean }> {
  const q = normalizeQuery(rawQuery);
  const key = `${scope}:${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return { tracks: hit.tracks, cached: true };

  const found = await yt<SearchResponse>("search", {
    part: "snippet",
    type: "video",
    q,
    maxResults: "20",
    videoEmbeddable: "true",
    videoSyndicated: "true",
    ...(scope === "music" ? { videoCategoryId: "10" } : {}),
  });
  const ids = [...new Set((found.items ?? []).map((i) => i.id?.videoId).filter((x): x is string => !!x))];
  let tracks: MusicTrack[] = [];
  if (ids.length) {
    const details = await yt<VideosResponse>("videos", { part: "snippet,contentDetails,status", id: ids.join(","), maxResults: "50" });
    const byId = new Map((details.items ?? []).map((v) => [v.id, v]));
    tracks = ids
      .map((id) => byId.get(id))
      .filter((v): v is NonNullable<typeof v> => !!v)
      .filter((v) => v.status?.privacyStatus === "public" && v.status.embeddable !== false && (!v.status.uploadStatus || v.status.uploadStatus === "processed"))
      .filter((v) => v.snippet.liveBroadcastContent !== "upcoming")
      .map((v) => ({
        videoId: v.id,
        title: v.snippet.title,
        channelTitle: v.snippet.channelTitle,
        thumbnailUrl: bestThumb(v.snippet.thumbnails, ["high", "medium", "standard", "default"]),
        durationSec: isoDurationToSec(v.contentDetails?.duration),
      }));
  }
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), tracks });
  return { tracks, cached: false };
}
