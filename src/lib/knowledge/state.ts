"use client";

import { useMemo } from "react";
import { useAppStore } from "@/lib/store";
import type { Creator, VideoState } from "@/types/domain";
import { creatorId, videoStateId } from "./ids";
import type { VideoItem } from "./types";

/** The first creator of the library. Its data always comes from the YouTube API. */
export const DEFAULT_CREATOR_INPUT = "@Michonq";

/** Registers the default creator once (never again if the user removed it). */
export function ensureDefaultCreator() {
  const s = useAppStore.getState();
  const id = creatorId(DEFAULT_CREATOR_INPUT);
  if (s.creators[id]) return;
  s.create("creators", { id, input: DEFAULT_CREATOR_INPUT, channelId: null, handle: null, title: null, thumbnailUrl: null });
}

export function addCreator(input: string): Creator {
  const s = useAppStore.getState();
  const id = creatorId(input);
  const existing = s.creators[id];
  if (existing) {
    if (existing.deletedAt) s.restore("creators", id);
    return useAppStore.getState().creators[id];
  }
  return s.create("creators", { id, input: input.trim(), channelId: null, handle: null, title: null, thumbnailUrl: null });
}

/** Creates or updates the single state row of a video. */
export function patchVideoState(video: Pick<VideoItem, "id" | "channelId" | "title" | "durationSec">, patch: Partial<VideoState>) {
  const s = useAppStore.getState();
  const id = videoStateId(video.id);
  const cur = s.videoStates[id];
  if (!cur) {
    s.create("videoStates", {
      id,
      videoId: video.id,
      channelId: video.channelId,
      videoTitle: video.title,
      progressSec: 0,
      durationSec: video.durationSec,
      watched: false,
      lastWatchedAt: null,
      favorite: false,
      categories: null,
      ...patch,
    });
    return;
  }
  if (cur.deletedAt) s.restore("videoStates", id);
  s.update("videoStates", id, patch);
}

export function useVideoState(videoId: string | null | undefined): VideoState | null {
  const st = useAppStore((s) => (videoId ? s.videoStates[videoStateId(videoId)] : undefined));
  return st && !st.deletedAt ? st : null;
}

/** videoId -> state, for library grids */
export function useVideoStates(): Map<string, VideoState> {
  const table = useAppStore((s) => s.videoStates);
  return useMemo(() => new Map(Object.values(table).filter((v) => !v.deletedAt).map((v) => [v.videoId, v])), [table]);
}
