import type { NoteReminder } from "@/types/domain";

export const REPEAT_OPTIONS: { value: NoteReminder["repeat"]; label: string; unit: [string, string] }[] = [
  { value: "once", label: "Una vez", unit: ["", ""] },
  { value: "hours", label: "Cada X horas", unit: ["hora", "horas"] },
  { value: "days", label: "Cada X días", unit: ["día", "días"] },
  { value: "weeks", label: "Cada X semanas", unit: ["semana", "semanas"] },
  { value: "months", label: "Cada X meses", unit: ["mes", "meses"] },
];

export const MAX_EVERY = 365;

function step(d: Date, r: NoteReminder): Date {
  const n = Math.max(1, Math.min(MAX_EVERY, Math.floor(r.every) || 1));
  const x = new Date(d);
  if (r.repeat === "hours") x.setHours(x.getHours() + n);
  else if (r.repeat === "days") x.setDate(x.getDate() + n);
  else if (r.repeat === "weeks") x.setDate(x.getDate() + 7 * n);
  else if (r.repeat === "months") {
    // the 31st in a shorter month is its last day, not the 1st-3rd of the next one
    x.setDate(1);
    x.setMonth(x.getMonth() + n);
    x.setDate(Math.min(d.getDate(), new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  }
  return x;
}

/**
 * The reminder after it fired at `now`: a one-time reminder ends (null); a
 * repeating one moves to its first occurrence after `now`, skipping the ones
 * missed while the app was closed.
 */
export function advanceReminder(r: NoteReminder, now: Date): NoteReminder | null {
  if (r.repeat === "once") return null;
  let next = new Date(r.at);
  if (Number.isNaN(next.getTime())) return null;
  for (let i = 0; next <= now && i < 100_000; i++) next = step(next, r);
  return { ...r, at: next.toISOString() };
}

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** "jue 24 dic, 09:00 · cada 2 días" */
export function describeReminder(r: NoteReminder): string {
  const o = REPEAT_OPTIONS.find((x) => x.value === r.repeat);
  if (!o || r.repeat === "once") return fmt(r.at);
  const n = Math.max(1, Math.floor(r.every) || 1);
  return `${fmt(r.at)} · cada ${n === 1 ? o.unit[0] : `${n} ${o.unit[1]}`}`;
}

/** First line of the note, for the notification body. */
export const noteTitle = (content: string) => {
  const line = content.split("\n").find((l) => l.trim())?.trim() ?? "Nota";
  return line.length > 90 ? `${line.slice(0, 89)}…` : line;
};

/** datetime-local value (device time) <-> ISO */
export const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/** Times the reminder goes off between `from` and `to` (inclusive), at most `max` (by default, enough for one every hour on a whole calendar page). */
export function reminderOccurrences(r: NoteReminder, from: Date, to: Date, max = 1200): Date[] {
  const out: Date[] = [];
  let t = new Date(r.at);
  if (Number.isNaN(t.getTime())) return out;
  for (let i = 0; t <= to && out.length < max && i < 100_000; i++) {
    if (t >= from) out.push(t);
    if (r.repeat === "once") break;
    t = step(t, r);
  }
  return out;
}
