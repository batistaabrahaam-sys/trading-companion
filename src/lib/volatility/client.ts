"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { VolatilitySnapshot } from "./types";

/**
 * One shared copy of the volatility snapshot for the whole app (dashboard widget
 * and monitor page). Polls every 15 minutes only while the tab is visible; the
 * manual refresh is limited to once a minute. The server caches the sources, so
 * these requests never reach Cboe or the NQ provider more often than its TTL.
 */

export const POLL_MS = 15 * 60_000;
export const REFRESH_COOLDOWN_MS = 60_000;

interface State {
  data: VolatilitySnapshot | null;
  loading: boolean;
  error: string | null;
  lastRequest: number;
}

let state: State = { data: null, loading: false, error: null, lastRequest: 0 };
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
};

let inflight: Promise<void> | null = null;
export function loadVolatility(force = false): Promise<void> {
  if (inflight) return inflight;
  const now = Date.now();
  if (!force && state.data && now - state.lastRequest < POLL_MS) return Promise.resolve();
  if (force && now - state.lastRequest < REFRESH_COOLDOWN_MS) return Promise.resolve();
  set({ loading: true, lastRequest: now });
  inflight = (async () => {
    try {
      const res = await fetch("/api/volatility", { credentials: "same-origin", cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Error ${res.status}`);
      set({ data: body as VolatilitySnapshot, error: null });
    } catch (e) {
      set({ error: e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Sin conexión con el servidor." });
    } finally {
      set({ loading: false });
      inflight = null;
    }
  })();
  return inflight;
}

let pollers = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const onVisible = () => document.visibilityState === "visible" && void loadVolatility();

function startPolling() {
  if (pollers++ > 0) return;
  timer = setInterval(() => document.visibilityState === "visible" && void loadVolatility(), 60_000);
  document.addEventListener("visibilitychange", onVisible);
}
function stopPolling() {
  if (--pollers > 0) return;
  if (timer) clearInterval(timer);
  timer = null;
  document.removeEventListener("visibilitychange", onVisible);
}

const server: State = { data: null, loading: false, error: null, lastRequest: 0 };

export function useVolatility() {
  const s = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => server,
  );
  useEffect(() => {
    void loadVolatility();
    startPolling();
    return stopPolling;
  }, []);
  return { ...s, refresh: () => loadVolatility(true) };
}
