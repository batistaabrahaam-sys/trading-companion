"use client";

import { getSupabase } from "@/lib/supabase/client";
import { idbDel, idbGet, idbKeys, idbSet } from "./idb";
import type { Segment, Transcript, TranscriptSource } from "./transcript";

/**
 * Transcripts the user imported. Stored on the device (IndexedDB) and, with a
 * Supabase account, in `video_transcripts` so other devices get them too.
 * Never generated: a video without an imported transcript has none.
 */

async function cloud() {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  return data.user ? { sb, userId: data.user.id } : null;
}

const missingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|could not find the table/i.test(e.message ?? ""));

export async function getTranscript(videoId: string): Promise<Transcript | null> {
  const local = await idbGet<Transcript>("transcripts", videoId).catch(() => undefined);
  if (local) return local;
  const c = await cloud().catch(() => null);
  if (!c) return null;
  const { data, error } = await c.sb.from("video_transcripts").select("source, language, segments, updated_at").eq("video_id", videoId).maybeSingle();
  if (error || !data) return null;
  const t: Transcript = { videoId, source: data.source as TranscriptSource, language: data.language, segments: data.segments as Segment[], importedAt: data.updated_at };
  await idbSet("transcripts", videoId, t).catch(() => {});
  return t;
}

export async function saveTranscript(t: Transcript): Promise<{ cloud: boolean }> {
  await idbSet("transcripts", t.videoId, t);
  const c = await cloud().catch(() => null);
  if (!c) return { cloud: false };
  const { error } = await c.sb
    .from("video_transcripts")
    .upsert({ user_id: c.userId, video_id: t.videoId, source: t.source, language: t.language, segments: t.segments, updated_at: t.importedAt });
  if (error && !missingTable(error)) throw error;
  return { cloud: !error };
}

export async function deleteTranscript(videoId: string) {
  await idbDel("transcripts", videoId);
  const c = await cloud().catch(() => null);
  if (c) await c.sb.from("video_transcripts").delete().eq("video_id", videoId);
}

/** ids of videos with a transcript on this device (plus cloud ones when signed in). */
export async function transcriptIds(): Promise<Set<string>> {
  const ids = new Set((await idbKeys("transcripts").catch(() => [])).map(String));
  const c = await cloud().catch(() => null);
  if (c) {
    const { data } = await c.sb.from("video_transcripts").select("video_id");
    data?.forEach((r) => ids.add(r.video_id as string));
  }
  return ids;
}
