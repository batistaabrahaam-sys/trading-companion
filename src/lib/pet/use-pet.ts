"use client";

import { useMemo } from "react";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday } from "@/lib/store/hooks";
import { computePet } from "./life";

/** The mascot today, or null before it is adopted. */
export function usePet() {
  const pet = useAppStore((s) => s.settings.pet);
  const trading = useAppStore((s) => s.settings.trading);
  const showTrading = useAppStore((s) => s.settings.showTrading);
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const tasks = useCollection("tasks");
  const workouts = useCollection("gymWorkouts");
  const books = useCollection("books");
  const today = useToday();
  const state = useMemo(
    () => (today ? computePet({ pet, tasks, workouts, books, trading, showTrading, today, tz, weekStartsOn }) : null),
    [pet, tasks, workouts, books, trading, showTrading, today, tz, weekStartsOn],
  );
  return { pet, state, today };
}

export const petName = (name: string) => name || "Tu pingüino";
export const MOOD_TEXT = { happy: "Feliz", calm: "Tranquilo", sad: "Triste", sick: "Enfermo" } as const;
export const LEVEL_TEXT = { chick: "Cría", thin: "Flaco", normal: "Adulto", fit: "En forma", strong: "Fuerte", elite: "Élite" } as const;
