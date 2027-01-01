import type { ISODate, Task, TaskState } from "@/types/domain";
import { addDaysKey, dayKey, weekdayOfKey, weekKeys } from "@/lib/time";
import { monthOf, type MonthKey } from "@/lib/progress/pins";

/* Pure domain helpers (safe on server and client). Re-exported by hooks.ts. */

export function isRecurring(t: Task) {
  return t.recurrence.type !== "none";
}

const createdDays = new Map<string, ISODate>();
/** Day a record was created on in the user's timezone (createdAt is UTC: in the Americas an evening is already the next day there). */
export function createdDay(t: { createdAt: string }, tz: string): ISODate {
  const key = `${tz}|${t.createdAt}`;
  let day = createdDays.get(key);
  if (!day) {
    if (createdDays.size > 5000) createdDays.clear();
    day = dayKey(new Date(t.createdAt), tz);
    createdDays.set(key, day);
  }
  return day;
}

/**
 * Each month has its own tasks: from this month on, a recurring task repeats only in the month it
 * was created in, and a pending one is not carried to the next. Before it they ran on, and those
 * months keep reading as they were lived.
 */
export const OWN_MONTH_FROM: MonthKey = "2027-01";

/** A recurring task runs on `day`: same month it was created in (any later one before OWN_MONTH_FROM). */
const runsOn = (t: Task, day: ISODate, tz: string) => monthOf(day) < OWN_MONTH_FROM || monthOf(createdDay(t, tz)) === monthOf(day);

/**
 * The task belongs to `month`: a one-off one to the month it was done in or, while pending, the one it is
 * due (else created) in; a recurring one to the month it was created in and any other it was done in.
 */
export function inMonth(t: Task, month: MonthKey, tz: string) {
  const created = monthOf(createdDay(t, tz));
  if (isRecurring(t)) return created === month || (month < OWN_MONTH_FROM && created < month) || t.completions.some((d) => monthOf(d) === month);
  return (t.completedAt ? monthOf(dayKey(new Date(t.completedAt), tz)) : t.dueDate ? monthOf(t.dueDate) : created) === month;
}

/** Recurring tasks of the latest earlier month that has any, to repeat them in `month`. None once `month` has its own. */
export function routinesToRepeat(tasks: Task[], month: MonthKey, tz: string): { from: MonthKey; tasks: Task[] } | null {
  const list = tasks.filter((t) => isRecurring(t) && !isSuspended(t));
  const last = addDaysKey(`${OWN_MONTH_FROM}-01`, -1).slice(0, 7);
  /** last month it ran in */
  const ran = (t: Task) => {
    const m = monthOf(createdDay(t, tz));
    return m < last ? last : m;
  };
  if (list.some((t) => ran(t) === month)) return null;
  const from = list.map(ran).filter((m) => m < month).sort().at(-1);
  return from ? { from, tasks: list.filter((t) => ran(t) === from) } : null;
}

/** First day of the week (0 = Sunday, 1 = Monday), from the user's settings. */
export type WeekStart = 0 | 1;

/**
 * A habit that is done once per week, not once per day: "Una vez por semana", a weekly task with a
 * single day (that day is only the preferred one), or an older task with scope "Semanal" that was
 * saved as repeating every day. Weekly tasks with several days stay per day.
 */
export function isWeekly(t: Task) {
  const r = t.recurrence;
  if (r.type === "weekly") return r.days.length <= 1;
  return t.scope === "weekly" && r.type !== "none";
}

/** Preferred weekday of a weekly habit (0 = Sunday), or null for "any day". */
export const preferredDay = (t: Task) => (t.recurrence.type === "weekly" && t.recurrence.days.length === 1 ? t.recurrence.days[0] : null);

/** Day on which a weekly habit was done in the week of `day`, or null. */
export function weekCompletion(t: Task, day: ISODate, ws: WeekStart): ISODate | null {
  const w = weekKeys(day, ws);
  return t.completions.filter((d) => d >= w[0] && d <= w[6]).sort()[0] ?? null;
}

/** A weekly habit exists from the week it was created in (or first done in). */
export function weekApplies(t: Task, day: ISODate, ws: WeekStart, tz: string) {
  const w = weekKeys(day, ws);
  return (createdDay(t, tz) <= w[6] && w.some((d) => runsOn(t, d, tz))) || weekCompletion(t, day, ws) !== null;
}

/**
 * The one day of the week that stands for a weekly habit: the day it was done or, while pending,
 * its preferred day (else the last day of the week, within the month of the task). Totals per day, week and month count it once.
 */
export function weekSlot(t: Task, day: ISODate, ws: WeekStart, tz: string): ISODate | null {
  const done = weekCompletion(t, day, ws);
  if (done) return done;
  if (!weekApplies(t, day, ws, tz)) return null;
  const week = weekKeys(day, ws);
  // the week OWN_MONTH_FROM starts in keeps its slot, so the month before it does not change
  const w = week[0] < `${OWN_MONTH_FROM}-01` && runsOn(t, week[0], tz) ? week : week.filter((d) => runsOn(t, d, tz));
  const pref = preferredDay(t);
  const slot = w.find((d) => weekdayOfKey(d) === pref);
  return !slot || slot < createdDay(t, tz) ? w[w.length - 1] : slot;
}

/** Day to record when the user checks a weekly habit for the week of `day`: never a day ahead of today in the current week. */
export function weekCheckDay(t: Task, day: ISODate, today: ISODate, ws: WeekStart): ISODate {
  const w = weekKeys(day, ws);
  return today >= w[0] && today <= w[6] && day > today ? today : day;
}

/** Weeks in a row a weekly habit was done, ending this week (or last week while this one is still open). */
export function weekStreak(t: Task, today: ISODate, ws: WeekStart) {
  let day = weekCompletion(t, today, ws) ? today : addDaysKey(today, -7);
  let n = 0;
  while (weekCompletion(t, day, ws)) {
    n++;
    day = addDaysKey(day, -7);
  }
  return n;
}

export function occursOn(t: Task, day: ISODate, ws: WeekStart, tz: string) {
  const r = t.recurrence;
  if (r.type === "none") return false;
  if (isWeekly(t)) return weekSlot(t, day, ws, tz) === day && (runsOn(t, day, tz) || t.completions.includes(day));
  if (createdDay(t, tz) > day || !runsOn(t, day, tz)) return t.completions.includes(day);
  if (r.type === "daily") return true;
  if (r.type === "weekdays") {
    const wd = weekdayOfKey(day);
    return wd >= 1 && wd <= 5;
  }
  return r.days.includes(weekdayOfKey(day));
}

/** Done for `day`; a weekly habit is done for the whole week. */
export function isDoneOn(t: Task, day: ISODate, ws: WeekStart) {
  if (!isRecurring(t)) return !!t.completedAt;
  return isWeekly(t) ? weekCompletion(t, day, ws) !== null : t.completions.includes(day);
}

/** Completions after checking (or unchecking) a recurring task on `day`. */
export function withCompletion(t: Task, day: ISODate, done: boolean, ws: WeekStart): ISODate[] {
  const period = isWeekly(t) ? weekKeys(day, ws) : [day];
  const rest = t.completions.filter((d) => !period.includes(d));
  return done ? [...rest, day] : rest;
}

export const isSuspended = (t: Task) => t.status === "suspended";

/* ------------------------------- counter tasks ------------------------------ */

/** Key of the counter of a one-off task (recurring tasks count per day). */
export const COUNT_ONCE = "once";
export const MAX_TARGET = 999;

/** Times the task has to be done; 1 for a plain task. */
export const targetOf = (t: Task) => Math.min(MAX_TARGET, Math.max(1, Math.floor(t.target ?? 1)));
export const isCounter = (t: Task) => targetOf(t) > 1;
/** Keys that hold the counter: the day, every day of the week for weekly habits, or COUNT_ONCE. */
const countKeys = (t: Task, day: ISODate, ws: WeekStart) => (!isRecurring(t) ? [COUNT_ONCE] : isWeekly(t) ? weekKeys(day, ws) : [day]);

/** Times done so far (per day if the task is recurring, per week for weekly habits). A done task reads as its full target. */
export function countOn(t: Task, day: ISODate, ws: WeekStart) {
  const n = Math.max(0, ...countKeys(t, day, ws).map((k) => Math.floor(t.progress?.[k] ?? 0)));
  return isDoneOn(t, day, ws) ? Math.max(n, targetOf(t)) : Math.min(n, targetOf(t) - 1);
}

/** Patch that sets the counter of a task to `n` (and completes or reopens it to match). */
export function counterPatch(t: Task, day: ISODate, n: number, now: string, ws: WeekStart): Partial<Task> {
  const target = targetOf(t);
  const value = Math.min(target, Math.max(0, Math.floor(n)));
  const keys = countKeys(t, day, ws);
  const progress = { ...(t.progress ?? {}) };
  for (const k of keys) delete progress[k];
  if (value) progress[keys[0]] = value;
  const patch: Partial<Task> = { progress };
  const done = value >= target;
  if (done !== isDoneOn(t, day, ws)) {
    if (isRecurring(t)) patch.completions = withCompletion(t, day, done, ws);
    else patch.completedAt = done ? now : null;
  }
  return patch;
}

/** En progreso / Hecho / Suspendido on a given day (recurring tasks are done per day). */
export function taskState(t: Task, day: ISODate, ws: WeekStart): TaskState {
  if (isSuspended(t)) return "suspended";
  return isDoneOn(t, day, ws) ? "done" : "progress";
}

export const TASK_STATE_LABEL: Record<TaskState, string> = { progress: "En progreso", done: "Hecho", suspended: "Suspendido" };

/** Tasks relevant for a day: due/undated open one-offs of its month + today's recurring + done today. Suspended tasks are left out. */
export function tasksForDay(tasks: Task[], day: ISODate, tz: string, ws: WeekStart) {
  return tasks.filter((t) => {
    if (isSuspended(t)) return false;
    if (t.scope === "weekly" && !isRecurring(t)) return false;
    if (isRecurring(t) && isWeekly(t)) {
      // stays on the list from its preferred day (or all week) until it is done, then only on the day it was done
      const done = weekCompletion(t, day, ws);
      if (done) return done === day;
      const slot = weekSlot(t, day, ws, tz);
      if (!slot || day < createdDay(t, tz) || !runsOn(t, day, tz)) return false;
      return preferredDay(t) == null || slot <= day;
    }
    if (isRecurring(t)) return occursOn(t, day, ws, tz);
    if (t.completedAt) return dayKey(new Date(t.completedAt), tz) === day;
    if (monthOf(day) >= OWN_MONTH_FROM && !inMonth(t, monthOf(day), tz)) return false;
    return !t.dueDate || t.dueDate <= day;
  });
}

const PRIO = { high: 0, medium: 1, low: 2 } as const;
export function sortTasks(tasks: Task[], day: ISODate, ws: WeekStart) {
  return [...tasks].sort((a, b) => {
    const da = isDoneOn(a, day, ws) ? 1 : 0;
    const db = isDoneOn(b, day, ws) ? 1 : 0;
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
