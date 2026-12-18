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

const clampNum = (v: number | null | undefined, max: number, step: number) =>
  v != null && Number.isFinite(v) && v > 0 ? Math.min(max, Number((Math.round(v / step) * step).toFixed(2))) : null;

/**
 * Drops empty sets and clamps values; never invents data. No field is required:
 * an exercise is kept when it has a name, a set, cardio data or a note.
 */
export function cleanEntries(entries: GymExerciseEntry[]): GymExerciseEntry[] {
  return entries
    .map((e): GymExerciseEntry => {
      const cardio = e.muscle === "cardio";
      const c = cardio ? (e.cardio ?? null) : null;
      return {
        ...e,
        name: e.name.trim().slice(0, 80),
        notes: e.notes.trim().slice(0, 500),
        calisthenics: cardio ? false : e.calisthenics,
        technique: Math.min(5, Math.max(1, Math.round(e.technique))),
        sets: cardio
          ? []
          : e.sets
              .filter((s) => (Number.isFinite(s.reps) && s.reps > 0) || (s.weightKg ?? 0) > 0)
              .map((s) => ({ reps: Number.isFinite(s.reps) && s.reps > 0 ? Math.min(999, Math.round(s.reps)) : 0, weightKg: clampNum(s.weightKg, 1000, 0.25) })),
        cardio: cardio ? { minutes: clampNum(c?.minutes, 1440, 1), distanceKm: clampNum(c?.distanceKm, 1000, 0.01), intensity: c?.intensity ?? null } : null,
      };
    })
    .filter((e) => e.name || e.sets.length || e.notes || (e.cardio && (e.cardio.minutes || e.cardio.distanceKm || e.cardio.intensity)));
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
