"use client";

import type { ChannelProfile, VideoAnswer, VideoItem, VideoPage } from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function get<T>(url: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  } catch {
    throw new ApiError("Sin conexión con el servidor.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Error ${res.status}`, res.status);
  return data as T;
}

export const fetchStatus = () => get<{ youtube: boolean; ai: boolean }>("/api/knowledge/status");
export const fetchChannel = (q: string) => get<{ channel: ChannelProfile }>(`/api/knowledge/channel?q=${encodeURIComponent(q)}`).then((r) => r.channel);
export const fetchUploadsPage = (playlist: string, pageToken: string | null) =>
  get<VideoPage>(`/api/knowledge/videos?playlist=${encodeURIComponent(playlist)}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`);
export const fetchVideos = (ids: string[]) => get<{ videos: VideoItem[] }>(`/api/knowledge/videos?ids=${ids.map(encodeURIComponent).join(",")}`).then((r) => r.videos);

export interface AskBody {
  video: { id: string; title: string; channelTitle: string; publishedAt?: string | null; durationSec?: number | null };
  transcript: { source: string; language?: string | null; strategy: string; totalChunks: number; chunks: { start: number; end: number; text: string }[] } | null;
  messages: { role: "user" | "assistant"; content: string }[];
  mode: "ask" | "simple" | "deeper" | "summary";
  atSec?: number | null;
  wantsExtra?: boolean;
}

export async function askVideo(body: AskBody, signal?: AbortSignal): Promise<VideoAnswer> {
  let res: Response;
  try {
    res = await fetch("/api/knowledge/chat", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError("Sin conexión con el servidor.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Error ${res.status}`, res.status);
  return data.answer as VideoAnswer;
}
