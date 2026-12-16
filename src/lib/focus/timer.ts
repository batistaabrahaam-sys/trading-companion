"use client";

import { useSyncExternalStore } from "react";

/**
 * Focus timer state shared by Focus Mode and the Focus widget (dashboard
 * window, floating window and compact view). Stored in localStorage so every
 * window of the app sees the same timer; `storage` events keep tabs in sync.
 */
export type FocusTimer = { endAt: number | null; remaining: number; total: number };

const KEY = "tc-focus-timer";
const EMPTY: FocusTimer = { endAt: null, remaining: 0, total: 0 };
const listeners = new Set<() => void>();
let cache: FocusTimer | null = null;

function read(): FocusTimer {
  if (typeof window === "undefined") return EMPTY;
  try {
    // migrate the previous per-tab value once
    const raw = localStorage.getItem(KEY) ?? sessionStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as FocusTimer) : EMPTY;
    return typeof v.remaining === "number" && typeof v.total === "number" ? v : EMPTY;
  } catch {
    return EMPTY;
  }
}

export function getFocusTimer(): FocusTimer {
  if (!cache) cache = read();
  return cache;
}

export function setFocusTimer(next: FocusTimer | ((p: FocusTimer) => FocusTimer)) {
  const v = typeof next === "function" ? next(getFocusTimer()) : next;
  cache = v;
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* storage full or blocked: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function subscribeFocusTimer(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    cache = read();
    cb();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFocusTimer(): FocusTimer {
  return useSyncExternalStore(subscribeFocusTimer, getFocusTimer, () => EMPTY);
}

export type FocusStatus = "running" | "paused" | "idle" | "done";
export interface FocusView {
  status: FocusStatus;
  leftMs: number;
  totalMs: number;
  elapsedMs: number;
  endAt: number | null;
}

/** Derives what to show from the stored timer, the configured minutes and the clock. */
export function focusView(t: FocusTimer, minutes: number, nowMs: number): FocusView {
  const idle = !t.endAt && t.remaining === t.total;
  const eff: FocusTimer = idle ? { endAt: null, remaining: minutes * 60_000, total: minutes * 60_000 } : t;
  const leftMs = eff.endAt ? Math.max(0, eff.endAt - nowMs) : eff.remaining;
  const status: FocusStatus = eff.endAt ? (leftMs === 0 ? "done" : "running") : leftMs === 0 ? "done" : idle ? "idle" : "paused";
  return { status, leftMs, totalMs: eff.total, elapsedMs: Math.max(0, eff.total - leftMs), endAt: eff.endAt && leftMs > 0 ? eff.endAt : null };
}

export const focusActions = {
  start(minutes: number, nowMs = Date.now()) {
    const v = focusView(getFocusTimer(), minutes, nowMs);
    const rem = v.leftMs > 0 ? v.leftMs : v.totalMs;
    setFocusTimer({ total: v.totalMs, remaining: rem, endAt: nowMs + rem });
  },
  pause(minutes: number, nowMs = Date.now()) {
    const v = focusView(getFocusTimer(), minutes, nowMs);
    setFocusTimer({ total: v.totalMs, remaining: v.leftMs, endAt: null });
  },
  reset(minutes: number) {
    setFocusTimer({ endAt: null, remaining: minutes * 60_000, total: minutes * 60_000 });
  },
};
