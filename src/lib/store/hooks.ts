"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useAppStore, alive } from "./index";
import type { CollectionName, EntityCollections, ISODate, Task } from "@/types/domain";
import { dayKey, weekdayOfKey } from "@/lib/time";

const hydrationListeners = new Set<() => void>();
let hydrated = false;

export function hydrateStore() {
  if (hydrated) return;
  const done = () => {
    hydrated = true;
    hydrationListeners.forEach((l) => l());
  };
  if (useAppStore.persist.hasHydrated()) return done();
  useAppStore.persist.onFinishHydration(done);
  void useAppStore.persist.rehydrate();
}

/** true only after persisted data is loaded on the client (avoids hydration mismatch). */
export function useHydrated() {
  return useSyncExternalStore(
    (cb) => {
      hydrationListeners.add(cb);
      return () => hydrationListeners.delete(cb);
    },
    () => hydrated,
    () => false,
  );
}

export function useCollection<K extends CollectionName>(col: K): EntityCollections[K][] {
  const table = useAppStore((s) => s[col]) as Record<string, EntityCollections[K]>;
  return useMemo(() => alive(table), [table]);
}

interface Clock {
  subscribe: (cb: () => void) => () => void;
  get: () => Date | null;
}
const clocks = new Map<number, Clock>();

function createClock(ms: number): Clock {
  let value: Date | null = null;
  let id: ReturnType<typeof setInterval> | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    subscribe: (cb) => {
      listeners.add(cb);
      if (!id) {
        value = new Date();
        id = setInterval(() => {
          value = new Date();
          listeners.forEach((l) => l());
        }, ms);
      }
      return () => {
        listeners.delete(cb);
        if (!listeners.size && id) {
          clearInterval(id);
          id = null;
        }
      };
    },
  };
}

function clockFor(ms: number) {
  let c = clocks.get(ms);
  if (!c) {
    c = createClock(ms);
    clocks.set(ms, c);
  }
  return c;
}

const serverNow = () => null;

/** Shared ticking clock; null on the server and during hydration to avoid mismatches. */
export function useNow(intervalMs = 1000) {
  const c = clockFor(intervalMs);
  return useSyncExternalStore(c.subscribe, c.get, serverNow);
}

export function useToday(): ISODate | null {
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(30_000);
  return now ? dayKey(now, tz) : null;
}

/* ------------------------------ task helpers ------------------------------ */

export function isRecurring(t: Task) {
  return t.recurrence.type !== "none";
}

export function occursOn(t: Task, day: ISODate) {
  const r = t.recurrence;
  if (t.createdAt.slice(0, 10) > day && r.type !== "none") return false;
  if (r.type === "daily") return true;
  if (r.type === "weekdays") {
    const wd = weekdayOfKey(day);
    return wd >= 1 && wd <= 5;
  }
  if (r.type === "weekly") return r.days.includes(weekdayOfKey(day));
  return false;
}

export function isDoneOn(t: Task, day: ISODate) {
  return isRecurring(t) ? t.completions.includes(day) : !!t.completedAt;
}

/** Tasks relevant for a day: due/undated open one-offs + today's recurring + done today. */
export function tasksForDay(tasks: Task[], day: ISODate, tz: string) {
  return tasks.filter((t) => {
    if (t.scope === "weekly" && !isRecurring(t)) return false;
    if (isRecurring(t)) return occursOn(t, day);
    if (t.completedAt) return dayKey(new Date(t.completedAt), tz) === day;
    return !t.dueDate || t.dueDate <= day;
  });
}

const PRIO = { high: 0, medium: 1, low: 2 } as const;
export function sortTasks(tasks: Task[], day: ISODate) {
  return [...tasks].sort((a, b) => {
    const da = isDoneOn(a, day) ? 1 : 0;
    const db = isDoneOn(b, day) ? 1 : 0;
    if (da !== db) return da - db;
    if (PRIO[a.priority] !== PRIO[b.priority]) return PRIO[a.priority] - PRIO[b.priority];
    return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
  });
}

/** Deterministic "rule of the day": favorites first, rotates daily. */
export function ruleOfDay<T extends { id: string; favorite: boolean; createdAt: string }>(rules: T[], day: ISODate): T | null {
  if (!rules.length) return null;
  const favs = rules.filter((r) => r.favorite);
  const pool = (favs.length ? favs : rules).slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  let h = 0;
  for (const ch of day) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

/** Media query subscription that is SSR-safe (false on the server). */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
