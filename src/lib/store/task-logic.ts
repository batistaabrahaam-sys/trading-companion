import type { ISODate, Task, TaskState } from "@/types/domain";
import { dayKey, weekdayOfKey } from "@/lib/time";

/* Pure domain helpers (safe on server and client). Re-exported by hooks.ts. */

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

export const isSuspended = (t: Task) => t.status === "suspended";

/** En progreso / Hecho / Suspendido on a given day (recurring tasks are done per day). */
export function taskState(t: Task, day: ISODate): TaskState {
  if (isSuspended(t)) return "suspended";
  return isDoneOn(t, day) ? "done" : "progress";
}

export const TASK_STATE_LABEL: Record<TaskState, string> = { progress: "En progreso", done: "Hecho", suspended: "Suspendido" };

/** Tasks relevant for a day: due/undated open one-offs + today's recurring + done today. Suspended tasks are left out. */
export function tasksForDay(tasks: Task[], day: ISODate, tz: string) {
  return tasks.filter((t) => {
    if (isSuspended(t)) return false;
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
