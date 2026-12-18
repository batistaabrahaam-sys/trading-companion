"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useAppStore, uid, nowISO } from "@/lib/store";
import { stableId } from "@/lib/knowledge/ids";
import type { GymExerciseEntry, GymGoal, GymProfile, GymWorkout } from "@/types/domain";

/** One training profile per account: the same id on every device. */
export const GYM_PROFILE_ID = stableId("gym-profile");

export function getProfile(): GymProfile | null {
  const p = useAppStore.getState().gymProfiles[GYM_PROFILE_ID];
  return p && !p.deletedAt ? p : null;
}

export function ensureProfile(defaultName: string): GymProfile {
  const cur = getProfile();
  if (cur) return cur;
  return useAppStore.getState().create("gymProfiles", {
    id: GYM_PROFILE_ID,
    username: defaultName.trim().slice(0, 40),
    goals: "",
    experience: "new",
    trainingType: "mixed",
    preferences: "",
    celebratedLevel: 1,
    celebratedAchievements: [],
  });
}

export function updateProfile(patch: Partial<GymProfile>) {
  if (!getProfile()) ensureProfile("");
  useAppStore.getState().update("gymProfiles", GYM_PROFILE_ID, patch);
}

/* -------------------------------- workouts -------------------------------- */
export const newEntryId = () => uid();

/** Drops empty sets and clamps values; never invents data. */
export function cleanEntries(entries: GymExerciseEntry[]): GymExerciseEntry[] {
  return entries
    .map((e) => ({
      ...e,
      name: e.name.trim().slice(0, 80),
      notes: e.notes.trim().slice(0, 500),
      technique: Math.min(5, Math.max(1, Math.round(e.technique))),
      sets: e.sets
        .filter((s) => Number.isFinite(s.reps) && s.reps > 0)
        .map((s) => ({ reps: Math.min(999, Math.round(s.reps)), weightKg: s.weightKg != null && s.weightKg > 0 ? Math.min(1000, Math.round(s.weightKg * 4) / 4) : null })),
    }))
    .filter((e) => e.name && e.sets.length);
}

export function saveWorkout(data: Omit<GymWorkout, "id" | "createdAt" | "updatedAt" | "deletedAt">, id?: string): GymWorkout {
  const st = useAppStore.getState();
  const clean = { ...data, title: data.title.trim().slice(0, 80), notes: data.notes.trim().slice(0, 1000), exercises: cleanEntries(data.exercises) };
  if (id && st.gymWorkouts[id]) {
    st.update("gymWorkouts", id, clean);
    return useAppStore.getState().gymWorkouts[id];
  }
  return st.create("gymWorkouts", clean);
}

export const deleteWorkout = (id: string) => useAppStore.getState().remove("gymWorkouts", id);
export const restoreWorkout = (id: string) => useAppStore.getState().restore("gymWorkouts", id);

/* ---------------------------------- goals ---------------------------------- */
export function createGoal(g: Pick<GymGoal, "title" | "kind" | "exercise" | "target">) {
  return useAppStore.getState().create("gymGoals", { ...g, title: g.title.trim().slice(0, 100), achievedAt: null });
}
export const markGoal = (id: string, achieved: boolean) => useAppStore.getState().update("gymGoals", id, { achievedAt: achieved ? nowISO() : null });
export const deleteGoal = (id: string) => useAppStore.getState().remove("gymGoals", id);

/* ----------------------- private body data (device only) ---------------------- */
/**
 * Optional height / body weight. Stored only in this browser, never synced and
 * never used for XP, levels or ranks.
 */
export const useGymPrivate = create<{ heightCm: number | null; weightKg: number | null; set: (p: { heightCm?: number | null; weightKg?: number | null }) => void; clear: () => void }>()(
  persist(
    (set) => ({
      heightCm: null,
      weightKg: null,
      set: (p) => set(p),
      clear: () => set({ heightCm: null, weightKg: null }),
    }),
    { name: "tc-gym-private", version: 1, storage: createJSONStorage(() => localStorage), partialize: (s) => ({ heightCm: s.heightCm, weightKg: s.weightKg }) },
  ),
);
