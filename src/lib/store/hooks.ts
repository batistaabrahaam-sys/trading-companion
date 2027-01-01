"use client";

import { TRADING_COLLECTIONS } from "@/lib/trading-mode";
import { useMemo, useSyncExternalStore } from "react";
import { useAppStore, alive } from "./index";
import type { CollectionName, EntityCollections, ISODate, TradingSession } from "@/types/domain";
import { dayKey } from "@/lib/time";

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
  // with trading turned off, its records are treated as if there were none, everywhere at once
  const off = useAppStore((s) => !s.settings.showTrading) && TRADING_COLLECTIONS.has(col);
  return useMemo(() => (off ? [] : alive(table)), [table, off]);
}

/** Every session with its log, the deleted ones too: removing a schedule does not erase what was done. */
export function useLoggedSessions(): TradingSession[] {
  const table = useAppStore((s) => s.sessions);
  const on = useAppStore((s) => s.settings.showTrading);
  return useMemo(() => (on ? Object.values(table) : []), [table, on]);
}

/** Whether the user wants the trading options (Configuración). */
export const useShowTrading = () => useAppStore((s) => s.settings.showTrading);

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

export { createdDay, taskMonth, isRecurring, occursOn, isDoneOn, tasksForDay, sortTasks, ruleOfDay, isSuspended, taskState, TASK_STATE_LABEL, countOn, targetOf, isCounter, isWeekly, weekCompletion, weekApplies, weekSlot, weekStreak, preferredDay, MAX_TARGET } from "./task-logic";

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
