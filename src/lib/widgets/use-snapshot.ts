"use client";

import { useMemo } from "react";
import { useAppStore } from "@/lib/store";
import { useCollection } from "@/lib/store/hooks";
import { focusView, useFocusTimer, getFocusTimer } from "@/lib/focus/timer";
import { alive } from "@/lib/store";
import { buildSnapshot, type WidgetSnapshot } from "./snapshot";

/** Live snapshot from the local store (recomputed when data or the clock changes). */
export function useWidgetSnapshot(now: Date | null): WidgetSnapshot | null {
  const settings = useAppStore((s) => s.settings);
  const tasks = useCollection("tasks");
  const rules = useCollection("rules");
  const notes = useCollection("notes");
  const sessions = useCollection("sessions");
  const timer = useFocusTimer();
  const t = now?.getTime() ?? 0;
  return useMemo(() => {
    if (!t) return null;
    const at = new Date(t);
    return buildSnapshot({ settings, tasks, rules, notes, sessions, focus: focusView(timer, settings.focusMinutes, t), now: at });
  }, [settings, tasks, rules, notes, sessions, timer, t]);
}

/** Same snapshot, read imperatively (used by the background publisher). */
export function snapshotNow(): WidgetSnapshot {
  const s = useAppStore.getState();
  const now = new Date();
  return buildSnapshot({
    settings: s.settings,
    tasks: alive(s.tasks),
    rules: s.settings.showTrading ? alive(s.rules) : [],
    notes: alive(s.notes),
    sessions: s.settings.showTrading ? alive(s.sessions) : [],
    focus: focusView(getFocusTimer(), s.settings.focusMinutes, now.getTime()),
    now,
  });
}
