"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/lib/store";
import { ApiError, fetchStatus } from "@/lib/knowledge/api";
import { getCachedLibrary, syncLibrary, type SyncProgress } from "@/lib/knowledge/library";
import { transcriptIds } from "@/lib/knowledge/transcripts";
import type { Library } from "@/lib/knowledge/types";
import type { Creator } from "@/types/domain";

let statusP: Promise<{ youtube: boolean; ai: boolean } | null> | null = null;

/** Which server integrations exist (YouTube key, AI key). null while loading or offline. */
export function useKnowledgeStatus() {
  const [s, setS] = useState<{ youtube: boolean; ai: boolean } | null>(null);
  useEffect(() => {
    statusP ??= fetchStatus().catch(() => {
      statusP = null;
      return null;
    });
    let live = true;
    void statusP.then((v) => live && setS(v));
    return () => {
      live = false;
    };
  }, []);
  return s;
}

/** Library of a creator: cached copy first, then the official API when asked (or when nothing is cached). */
export function useLibrary(creator: Creator | null | undefined) {
  const [library, setLibrary] = useState<Library | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [progress, setProgress] = useState<SyncProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    if (!creator) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setSyncing(true);
    setError(null);
    setProgress({ loaded: 0, total: null, page: 0 });
    try {
      const lib = await syncLibrary(creator.channelId ?? creator.input, setProgress, ac.signal);
      if (ac.signal.aborted) return;
      setLibrary(lib);
      const c = lib.channel;
      if (creator.channelId !== c.id || creator.title !== c.title || creator.thumbnailUrl !== c.avatarUrl || creator.handle !== c.handle) {
        useAppStore.getState().update("creators", creator.id, { channelId: c.id, title: c.title, handle: c.handle, thumbnailUrl: c.avatarUrl });
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      setError(e instanceof ApiError || e instanceof Error ? e.message : String(e));
      // keep whatever pages were saved
      const cid = creator.channelId;
      if (cid) setLibrary((await getCachedLibrary(cid).catch(() => undefined)) ?? null);
    } finally {
      if (abort.current === ac) {
        setSyncing(false);
        abort.current = null;
      }
    }
  }, [creator]);

  const creatorKey = creator?.id;
  const channelId = creator?.channelId;
  useEffect(() => {
    let live = true;
    void (async () => {
      const cached = channelId ? await getCachedLibrary(channelId).catch(() => undefined) : undefined;
      if (!live) return;
      setLibrary(cached ?? null);
      setLoaded(true);
    })();
    return () => {
      live = false;
    };
  }, [creatorKey, channelId]);

  useEffect(() => () => abort.current?.abort(), []);
  return { library, loaded, syncing, progress, error, refresh };
}

/** Video ids that have an imported transcript (device + cloud). */
export function useTranscriptIds() {
  const [ids, setIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    void transcriptIds().then((s) => live && setIds(s));
    return () => {
      live = false;
    };
  }, []);
  return ids;
}

/** Same as useState but persisted in localStorage (device-only drafts). */
export function useDraft(key: string) {
  const [v, setV] = useState(() => (typeof window === "undefined" ? "" : (localStorage.getItem(key) ?? "")));
  const set = useCallback(
    (next: string) => {
      setV(next);
      try {
        if (next) localStorage.setItem(key, next);
        else localStorage.removeItem(key);
      } catch {
        /* quota / private mode */
      }
    },
    [key],
  );
  return [v, set] as const;
}
