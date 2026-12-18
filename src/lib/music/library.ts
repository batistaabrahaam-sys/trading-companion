"use client";

import { useAppStore, nowISO } from "@/lib/store";
import { stableId } from "@/lib/knowledge/ids";
import type { MusicTrack } from "@/types/domain";
import { dedupe, toTrack } from "./queue";

/** Music library (favorites, playlists, history) on top of the synced app store. */

export const favoriteId = (videoId: string) => stableId(`music-fav:${videoId}`);
export const historyId = (videoId: string) => stableId(`music-hist:${videoId}`);

/** History keeps the latest plays only. */
export const HISTORY_LIMIT = 200;

export function isFavorite(videoId: string): boolean {
  const f = useAppStore.getState().musicFavorites[favoriteId(videoId)];
  return !!f && !f.deletedAt;
}

/** Returns the new favorite state. */
export function toggleFavorite(track: MusicTrack): boolean {
  const st = useAppStore.getState();
  const id = favoriteId(track.videoId);
  const cur = st.musicFavorites[id];
  if (cur && !cur.deletedAt) {
    st.remove("musicFavorites", id);
    return false;
  }
  st.create("musicFavorites", { ...toTrack(track), id });
  return true;
}

export function removeFavorite(videoId: string) {
  const st = useAppStore.getState();
  const id = favoriteId(videoId);
  if (st.musicFavorites[id] && !st.musicFavorites[id].deletedAt) st.remove("musicFavorites", id);
}

export function recordPlay(track: MusicTrack) {
  const st = useAppStore.getState();
  const id = historyId(track.videoId);
  const cur = st.musicHistory[id];
  const playedAt = nowISO();
  if (cur) st.update("musicHistory", id, { ...toTrack(track), playedAt, playCount: (cur.deletedAt ? 0 : cur.playCount) + 1, deletedAt: null });
  else st.create("musicHistory", { ...toTrack(track), id, playedAt, playCount: 1 });
  // trim the oldest entries (soft delete, so other devices drop them too)
  const live = Object.values(useAppStore.getState().musicHistory).filter((h) => !h.deletedAt);
  if (live.length > HISTORY_LIMIT) {
    live
      .sort((a, b) => b.playedAt.localeCompare(a.playedAt))
      .slice(HISTORY_LIMIT)
      .forEach((h) => st.remove("musicHistory", h.id));
  }
}

export function clearHistory() {
  const st = useAppStore.getState();
  Object.values(st.musicHistory)
    .filter((h) => !h.deletedAt)
    .forEach((h) => st.remove("musicHistory", h.id));
}

export function removeHistory(videoId: string) {
  const st = useAppStore.getState();
  const id = historyId(videoId);
  if (st.musicHistory[id] && !st.musicHistory[id].deletedAt) st.remove("musicHistory", id);
}

/* -------------------------------- playlists -------------------------------- */
export function createPlaylist(name: string, description = "", tracks: MusicTrack[] = []) {
  return useAppStore.getState().create("musicPlaylists", { name: name.trim().slice(0, 80) || "Nueva playlist", description: description.trim().slice(0, 300), tracks: dedupe(tracks.map(toTrack)) });
}

export function renamePlaylist(id: string, name: string, description: string) {
  useAppStore.getState().update("musicPlaylists", id, { name: name.trim().slice(0, 80) || "Playlist", description: description.trim().slice(0, 300) });
}

export function deletePlaylist(id: string) {
  useAppStore.getState().remove("musicPlaylists", id);
}

/** Returns false when the song was already in the playlist. */
export function addToPlaylist(id: string, track: MusicTrack): boolean {
  const st = useAppStore.getState();
  const p = st.musicPlaylists[id];
  if (!p || p.deletedAt) return false;
  if (p.tracks.some((t) => t.videoId === track.videoId)) return false;
  st.update("musicPlaylists", id, { tracks: [...p.tracks, toTrack(track)] });
  return true;
}

export function removeFromPlaylist(id: string, videoId: string) {
  const st = useAppStore.getState();
  const p = st.musicPlaylists[id];
  if (p) st.update("musicPlaylists", id, { tracks: p.tracks.filter((t) => t.videoId !== videoId) });
}

export function movePlaylistTrack(id: string, from: number, to: number) {
  const st = useAppStore.getState();
  const p = st.musicPlaylists[id];
  if (!p || from === to || to < 0 || to >= p.tracks.length) return;
  const tracks = [...p.tracks];
  const [t] = tracks.splice(from, 1);
  tracks.splice(to, 0, t);
  st.update("musicPlaylists", id, { tracks });
}
