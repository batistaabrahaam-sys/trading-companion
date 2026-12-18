"use client";

import type { MusicTrack } from "@/types/domain";

export class MusicApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export interface SearchResult {
  query: string;
  scope: "music" | "all";
  tracks: MusicTrack[];
}

/* Each search.list call costs 100 quota units: repeat queries come from memory. */
const cache = new Map<string, SearchResult>();

export async function searchMusic(q: string, scope: "music" | "all", signal?: AbortSignal): Promise<SearchResult> {
  const key = `${scope}:${q.trim().toLowerCase().replace(/\s+/g, " ")}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let res: Response;
  try {
    res = await fetch(`/api/music/search?q=${encodeURIComponent(q.trim())}&scope=${scope}`, { credentials: "same-origin", signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new MusicApiError("Sin conexión con el servidor.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new MusicApiError(data.error || `Error ${res.status}`, res.status);
  const out = data as SearchResult;
  if (cache.size > 100) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}
