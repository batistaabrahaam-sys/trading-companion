"use client";

import { idbAll, idbGet, idbSet } from "./idb";
import { fetchChannel, fetchUploadsPage, fetchVideos } from "./api";
import type { Library, VideoItem } from "./types";

/** Cached library of a channel (by channel id). */
export const getCachedLibrary = (channelId: string) => idbGet<Library>("libraries", channelId);

/** Finds a video in any cached library. */
export async function findCachedVideo(videoId: string): Promise<{ video: VideoItem; library: Library } | null> {
  const libs = await idbAll<Library>("libraries").catch(() => [] as Library[]);
  for (const library of libs) {
    const video = library.videos.find((v) => v.id === videoId);
    if (video) return { video, library };
  }
  return null;
}

export async function loadVideo(videoId: string): Promise<VideoItem | null> {
  const cached = await findCachedVideo(videoId);
  if (cached) return cached.video;
  const [v] = await fetchVideos([videoId]);
  return v ?? null;
}

export interface SyncProgress {
  loaded: number;
  total: number | null;
  page: number;
}

/**
 * Reads the channel profile and EVERY page of its uploads playlist (50 per page)
 * through the official API. Videos are sorted newest first. Writes the cache
 * after each page so a long import survives a reload.
 */
export async function syncLibrary(input: string, onProgress?: (p: SyncProgress) => void, signal?: AbortSignal): Promise<Library> {
  const channel = await fetchChannel(input);
  const prev = await getCachedLibrary(channel.id);
  const byId = new Map<string, VideoItem>();
  let token: string | null = null;
  let page = 0;
  let skipped = 0;
  let total: number | null = null;
  do {
    if (signal?.aborted) throw new DOMException("Cancelado", "AbortError");
    const res = await fetchUploadsPage(channel.uploadsPlaylistId, token);
    page++;
    res.videos.forEach((v) => byId.set(v.id, v));
    skipped += res.skipped;
    total = res.totalResults ?? total;
    token = res.nextPageToken;
    onProgress?.({ loaded: byId.size, total, page });
    if (token) {
      // partial save: keep what we have plus older cached videos not seen yet
      const partial = [...byId.values(), ...(prev?.videos ?? []).filter((v) => !byId.has(v.id))];
      await idbSet("libraries", channel.id, { channel, videos: sortVideos(partial), complete: false, skipped, fetchedAt: prev?.fetchedAt ?? new Date().toISOString() } satisfies Library);
    }
  } while (token);
  const lib: Library = { channel, videos: sortVideos([...byId.values()]), complete: true, skipped, fetchedAt: new Date().toISOString() };
  await idbSet("libraries", channel.id, lib);
  return lib;
}

export const sortVideos = (v: VideoItem[]) => [...v].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
