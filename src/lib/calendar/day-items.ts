import type { DailyGoal, GymWorkout, ISODate, Note, Recap, Reminder, Task } from "@/types/domain";
import { dayKey, weekdayOfKey } from "@/lib/time";
import { isDoneOn, isRecurring, isSuspended, occursOn } from "@/lib/store/task-logic";
import { isTrained } from "@/lib/gym/progress";
import { noteTitle, reminderOccurrences } from "@/lib/notes/reminders";

/**
 * What each day of the calendar holds, from the data the user already keeps:
 * tasks (due that day, recurring on that day, or completed that day), daily
 * goals, note reminders, reminders, workouts and trading recaps.
 */
export type DayItemKind = "task" | "goal" | "note" | "reminder" | "gym" | "recap";

export interface DayItem {
  kind: DayItemKind;
  /** entity id */
  id: string;
  title: string;
  done?: boolean;
  /** HH:mm, when it has a time */
  time?: string;
  /** shown in the day list but not as a dot on the grid (daily reminders would fill every day) */
  minor?: boolean;
}

export interface CalendarInput {
  tasks: Task[];
  goals: DailyGoal[];
  notes: Note[];
  reminders: Reminder[];
  workouts: GymWorkout[];
  recaps: Recap[];
  tz: string;
  weekStartsOn: 0 | 1;
}

const hm = (d: Date, tz: string) => new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(d);

export function buildCalendar(input: CalendarInput, days: ISODate[]): Map<ISODate, DayItem[]> {
  const map = new Map<ISODate, DayItem[]>(days.map((d) => [d, []]));
  if (!days.length) return map;
  const push = (d: ISODate, item: DayItem) => map.get(d)?.push(item);
  const first = days[0];
  const last = days[days.length - 1];

  for (const t of input.tasks) {
    if (isSuspended(t)) continue;
    if (isRecurring(t)) {
      for (const d of days) if (occursOn(t, d, input.weekStartsOn, input.tz)) push(d, { kind: "task", id: t.id, title: t.title, done: isDoneOn(t, d, input.weekStartsOn) });
    } else if (t.dueDate) {
      push(t.dueDate, { kind: "task", id: t.id, title: t.title, done: !!t.completedAt });
    } else if (t.completedAt) {
      push(dayKey(new Date(t.completedAt), input.tz), { kind: "task", id: t.id, title: t.title, done: true });
    }
  }

  for (const g of input.goals) push(g.date, { kind: "goal", id: g.id, title: g.text, done: g.done });

  // a day around the range, so time zones never drop an occurrence at the edges
  const from = new Date(`${first}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(`${last}T23:59:59Z`);
  to.setUTCDate(to.getUTCDate() + 1);
  for (const n of input.notes) {
    if (!n.reminder) continue;
    for (const at of reminderOccurrences(n.reminder, from, to)) {
      push(dayKey(at, input.tz), { kind: "note", id: n.id, title: noteTitle(n.content), time: hm(at, input.tz) });
    }
  }

  for (const r of input.reminders) {
    if (!r.enabled) continue;
    if (r.repeat === "once") {
      if (r.date) push(r.date, { kind: "reminder", id: r.id, title: r.title, time: r.time });
      continue;
    }
    for (const d of days) {
      const wd = weekdayOfKey(d);
      if (r.repeat === "daily" || (wd >= 1 && wd <= 5)) push(d, { kind: "reminder", id: r.id, title: r.title, time: r.time, minor: true });
    }
  }

  for (const w of input.workouts) if (isTrained(w)) push(w.date, { kind: "gym", id: w.id, title: w.title || "Entrenamiento", done: true });
  for (const r of input.recaps) push(r.date, { kind: "recap", id: r.id, title: "Recap de la sesión", done: true });

  const order: Record<DayItemKind, number> = { note: 0, reminder: 1, task: 2, goal: 3, gym: 4, recap: 5 };
  for (const list of map.values()) list.sort((a, b) => order[a.kind] - order[b.kind] || (a.time ?? "").localeCompare(b.time ?? ""));
  return map;
}
