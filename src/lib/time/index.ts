import { TZDate } from "@date-fns/tz";
import type { ISODate, TradingSession } from "@/types/domain";

export const browserTimezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

export const pad = (n: number) => String(n).padStart(2, "0");

/** Calendar day (YYYY-MM-DD) of an instant in a timezone. */
export function dayKey(date: Date, tz: string): ISODate {
  const z = new TZDate(date.getTime(), tz);
  return `${z.getFullYear()}-${pad(z.getMonth() + 1)}-${pad(z.getDate())}`;
}

export function parseDayKey(key: ISODate) {
  const [y, m, d] = key.split("-").map(Number);
  return { y, m: m - 1, d };
}

/** Add days to a day key (pure calendar math, DST-free). */
export function addDaysKey(key: ISODate, n: number): ISODate {
  const { y, m, d } = parseDayKey(key);
  const dt = new Date(Date.UTC(y, m, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

/** Day of week (0=Sun) for a day key. */
export function weekdayOfKey(key: ISODate) {
  const { y, m, d } = parseDayKey(key);
  return new Date(Date.UTC(y, m, d)).getUTCDay();
}

export function weekKeys(key: ISODate, weekStartsOn: 0 | 1): ISODate[] {
  const wd = weekdayOfKey(key);
  const offset = (wd - weekStartsOn + 7) % 7;
  const start = addDaysKey(key, -offset);
  return Array.from({ length: 7 }, (_, i) => addDaysKey(start, i));
}

export function formatTime(date: Date, tz: string, withSeconds = false) {
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" } : {}),
    hourCycle: "h23", // hour12: false prints midnight as 24:00 in some browsers
    timeZone: tz,
  }).format(date);
}

export function formatLongDate(date: Date, tz: string) {
  return new Intl.DateTimeFormat("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: tz,
  }).format(date);
}

export function formatDayKey(key: ISODate, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) {
  const { y, m, d } = parseDayKey(key);
  return new Intl.DateTimeFormat("es", { ...opts, timeZone: "UTC" }).format(new Date(Date.UTC(y, m, d, 12)));
}

export function hourInTz(date: Date, tz: string) {
  return new TZDate(date.getTime(), tz).getHours();
}

export function formatCountdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return `${d}d ${pad(h % 24)}h`;
  }
  return `${pad(h)}:${pad(m)}:${pad(sec)}`;
}

/* ---------------------------- Trading sessions ---------------------------- */

export interface SessionOccurrence {
  start: Date;
  end: Date;
}

function hm(v: string) {
  const [h, m] = v.split(":").map(Number);
  return { h: h || 0, m: m || 0 };
}

/**
 * Occurrence starting on a given market-local calendar day. Built in the
 * market timezone, so DST transitions (London/New York) are handled per day.
 */
export function occurrenceOn(session: TradingSession, y: number, m: number, d: number): SessionOccurrence {
  const s = hm(session.start);
  const e = hm(session.end);
  const start = new TZDate(y, m, d, s.h, s.m, 0, session.timezone);
  let end = new TZDate(y, m, d, e.h, e.m, 0, session.timezone);
  if (end.getTime() <= start.getTime()) end = new TZDate(y, m, d + 1, e.h, e.m, 0, session.timezone);
  return { start: new Date(start.getTime()), end: new Date(end.getTime()) };
}

export type Schedule = Pick<TradingSession, "start" | "end" | "days">;

/**
 * The same hours written in another timezone, with the difference that both zones have at `at`.
 * The days move too when the start falls on another day (Tokyo's Monday is Sunday evening in New York).
 */
export function convertSchedule<T extends Schedule>(s: T, from: string, to: string, at: Date): T {
  const offset = (tz: string) => new TZDate(at.getTime(), tz).getTimezoneOffset();
  const diff = offset(from) - offset(to);
  if (!diff || !s.start || !s.end) return s;
  const move = (v: string) => {
    const t = hm(v);
    const total = t.h * 60 + t.m + diff;
    const min = ((total % 1440) + 1440) % 1440;
    return { time: `${pad(Math.floor(min / 60))}:${pad(min % 60)}`, days: Math.floor(total / 1440) };
  };
  const start = move(s.start);
  return { ...s, start: start.time, end: move(s.end).time, days: s.days.map((d) => (d + start.days + 7) % 7) };
}

/** "America/New_York" → "New York" */
export const zoneCity = (tz: string) => (tz.split("/").pop() ?? tz).replace(/_/g, " ");

export type SessionState =
  | { kind: "open"; occurrence: SessionOccurrence; msLeft: number; progress: number }
  | { kind: "upcoming"; occurrence: SessionOccurrence; msUntil: number }
  | { kind: "none" };

export function sessionState(session: TradingSession, now: Date): SessionState {
  if (!session.days.length) return { kind: "none" };
  const local = new TZDate(now.getTime(), session.timezone);
  const y = local.getFullYear();
  const m = local.getMonth();
  const d = local.getDate();
  let upcoming: SessionOccurrence | null = null;
  for (let i = -1; i <= 8; i++) {
    const probe = new TZDate(y, m, d + i, 12, 0, 0, session.timezone);
    if (!session.days.includes(probe.getDay())) continue;
    const occ = occurrenceOn(session, probe.getFullYear(), probe.getMonth(), probe.getDate());
    const t = now.getTime();
    if (t >= occ.start.getTime() && t < occ.end.getTime()) {
      const total = occ.end.getTime() - occ.start.getTime();
      return { kind: "open", occurrence: occ, msLeft: occ.end.getTime() - t, progress: (t - occ.start.getTime()) / total };
    }
    if (occ.start.getTime() > t && !upcoming) upcoming = occ;
  }
  return upcoming ? { kind: "upcoming", occurrence: upcoming, msUntil: upcoming.start.getTime() - now.getTime() } : { kind: "none" };
}

export function listTimezones(): string[] {
  try {
    const fn = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf;
    if (fn) return fn("timeZone");
  } catch {
    /* ignore */
  }
  return ["UTC", "America/New_York", "America/Chicago", "Europe/London", "Europe/Madrid", "Asia/Tokyo", "Australia/Sydney"];
}

export const WEEKDAYS_SHORT = ["D", "L", "M", "X", "J", "V", "S"];
export const WEEKDAYS_LONG = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
