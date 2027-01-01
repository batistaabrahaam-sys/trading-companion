"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { GymWorkout, ISODate, MuscleGroup } from "@/types/domain";
import { useSyncStatus } from "@/lib/sync/status";

/**
 * The workout that is going on. It is written down while training: the clock starts when it is opened, it can be saved
 * after MIN_MINUTES, and its date is the day it started. It stays on this device, so that closing the app loses nothing.
 */
export const MIN_MINUTES = 10;
/** One that started before midnight can still be saved these hours later. */
const LATE_HOURS = 6;

export interface SetDraft {
  reps: string;
  weight: string;
}
export interface EntryDraft {
  id: string;
  name: string;
  muscle: MuscleGroup;
  calisthenics: boolean;
  sets: SetDraft[];
  technique: number;
  notes: string;
  minutes: string;
  distance: string;
  intensity: 1 | 2 | 3 | null;
}
export interface LiveWorkout {
  /** account it belongs to; null without one */
  email: string | null;
  start: number;
  date: ISODate;
  title: string;
  duration: string;
  notes: string;
  entries: EntryDraft[];
}

const useStore = create<{ live: LiveWorkout | null }>()(persist((): { live: LiveWorkout | null } => ({ live: null }), { name: "tc-gym-live" }));
const account = () => useSyncStatus.getState().email;

// without connection, or while the app opens, the account is not known: only another account hides it
const mine = (live: LiveWorkout | null, email: string | null) => (live && (!live.email || !email || live.email === email) ? live : null);
export const liveNow = () => mine(useStore.getState().live, account());
export function useLive(): LiveWorkout | null {
  const email = useSyncStatus((s) => s.email);
  return mine(
    useStore((s) => s.live),
    email,
  );
}
export const patchLive = (p: Partial<LiveWorkout>) => useStore.setState((s) => (s.live ? { live: { ...s.live, ...p } } : s));
export const clearLive = () => useStore.setState({ live: null });

const expired = (l: LiveWorkout, today: ISODate) => l.date !== today && Date.now() - l.start > LATE_HOURS * 3_600_000;

/**
 * Starts a workout, or goes on with the one there is. `restarted`: it was from another day, so what was written stays but
 * the clock starts again today.
 */
export function startLive(today: ISODate, template: GymWorkout | undefined, entries: () => EntryDraft[]): "new" | "going" | "restarted" {
  const live = liveNow();
  if (live && !expired(live, today)) return "going";
  const clock = { start: Date.now(), date: today, duration: "" };
  if (live && !template) {
    patchLive(clock);
    return "restarted";
  }
  useStore.setState({ live: { email: account(), ...clock, title: template?.title ?? "", notes: "", entries: entries() } });
  return "new";
}

export const minutesOf = (l: LiveWorkout, now: number) => Math.max(0, Math.floor((now - l.start) / 60_000));
/** Seconds left before it can be saved. */
export const secondsLeft = (l: LiveWorkout, now: number) => Math.max(0, Math.ceil((l.start + MIN_MINUTES * 60_000 - now) / 1000));
