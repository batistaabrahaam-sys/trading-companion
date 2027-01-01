"use client";

import { useMemo } from "react";
import { useAppStore } from "@/lib/store";
import { useCollection, useLoggedSessions, useShowTrading, useToday } from "@/lib/store/hooks";
import { DEFAULT_TRADING } from "@/lib/appearance";
import { computeStats } from "@/lib/gym/progress";
import { computeHistory, type MonthResult } from "./monthly";

/** Monthly progress of every month with data, newest first (index 0 = current month). */
export function useMonthlyProgress(): MonthResult[] | null {
  const tasks = useCollection("tasks");
  const goals = useCollection("goals");
  const workouts = useCollection("gymWorkouts");
  const gymGoals = useCollection("gymGoals");
  const books = useCollection("books");
  const recaps = useCollection("recaps");
  const sessions = useCollection("sessions");
  const logged = useLoggedSessions();
  const log = useAppStore((s) => s.settings.trading);
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const settings = useAppStore((s) => s.settings.monthly);
  const trading = useShowTrading();
  const today = useToday();

  return useMemo(() => {
    if (!today) return null;
    const gym = computeStats(workouts, gymGoals, today, weekStartsOn, tz);
    const gymPins = new Map(gym.pinHistory.map((h) => [h.month, h.pin]));
    return computeHistory({ tasks, goals, workouts, gymPins, books, recaps, sessions, logged, trading: trading ? log : DEFAULT_TRADING, tz, today, weekStartsOn, settings: trading ? settings : { ...settings, areas: { ...settings.areas, journal: false } } });
  }, [trading, tasks, goals, workouts, gymGoals, books, recaps, sessions, logged, log, tz, weekStartsOn, settings, today]);
}
