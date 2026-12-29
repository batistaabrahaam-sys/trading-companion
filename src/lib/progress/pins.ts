import type { ISODate } from "@/types/domain";

/**
 * Recognition pins. Every month starts from zero and earns its own pin, so the
 * history becomes a collection: one pin per month (overall, per area and in
 * Gym Zone).
 */
export type PinTier = "bronze" | "silver" | "gold" | "platinum" | "diamond" | "elite";

export interface PinMeta {
  id: PinTier;
  name: string;
  /** RGB triplet */
  color: string;
}

export const PIN_TIERS: PinMeta[] = [
  { id: "bronze", name: "Bronce", color: "214 140 82" },
  { id: "silver", name: "Plata", color: "196 206 220" },
  { id: "gold", name: "Oro", color: "246 196 70" },
  { id: "platinum", name: "Platino", color: "150 232 214" },
  { id: "diamond", name: "Diamante", color: "92 214 255" },
  { id: "elite", name: "Élite", color: "186 150 255" },
];
export const PIN_META = Object.fromEntries(PIN_TIERS.map((p) => [p.id, p])) as Record<PinTier, PinMeta>;
export const pinIndex = (t: PinTier | null) => (t ? PIN_TIERS.findIndex((p) => p.id === t) : -1);

/** Minimum monthly score (0-1) for each pin of the monthly progress. */
export const SCORE_PINS: { id: PinTier; min: number }[] = [
  { id: "bronze", min: 0.25 },
  { id: "silver", min: 0.45 },
  { id: "gold", min: 0.65 },
  { id: "platinum", min: 0.8 },
  { id: "diamond", min: 0.9 },
  { id: "elite", min: 0.97 },
];

export function pinForScore(score: number | null): PinTier | null {
  if (score == null) return null;
  let tier: PinTier | null = null;
  for (const p of SCORE_PINS) if (score >= p.min - 1e-9) tier = p.id;
  return tier;
}

/**
 * Pin of the month, earned by tasks completed in the month (a counter task counts
 * once, when it reaches its target; a recurring task counts once per day done).
 */
export const TASK_PINS: { id: PinTier; min: number }[] = [
  { id: "bronze", min: 3 },
  { id: "silver", min: 5 },
  { id: "gold", min: 7 },
  { id: "diamond", min: 10 },
];

export function pinForTasks(done: number): PinTier | null {
  let tier: PinTier | null = null;
  for (const p of TASK_PINS) if (done >= p.min) tier = p.id;
  return tier;
}

/** Next task pin above the current one and the tasks it needs, null at the top. */
export function nextTaskPin(done: number): { id: PinTier; min: number; left: number } | null {
  const next = TASK_PINS.find((p) => done < p.min);
  return next ? { ...next, left: next.min - done } : null;
}


/* ---------------------------------- months --------------------------------- */
export type MonthKey = string; // YYYY-MM

export const monthOf = (day: ISODate): MonthKey => day.slice(0, 7);
export const monthStart = (m: MonthKey): ISODate => `${m}-01`;
export function monthEnd(m: MonthKey): ISODate {
  const [y, mo] = m.split("-").map(Number);
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return `${m}-${String(last).padStart(2, "0")}`;
}
export function addMonths(m: MonthKey, n: number): MonthKey {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(Date.UTC(y, mo - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}
/** Months from `from` to `to`, inclusive, oldest first; only the latest `max`. */
export function monthRange(from: MonthKey, to: MonthKey, max = 36): MonthKey[] {
  const out: MonthKey[] = [];
  const oldest = addMonths(to, 1 - max);
  let m = from > to ? to : from < oldest ? oldest : from;
  while (m <= to) {
    out.push(m);
    m = addMonths(m, 1);
  }
  return out;
}
export function monthLabel(m: MonthKey, opts: { year?: boolean } = {}): string {
  const [y, mo] = m.split("-").map(Number);
  const name = new Intl.DateTimeFormat("es", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, mo - 1, 1)));
  return opts.year === false ? name : `${name} ${y}`;
}
/** Days of the month that count so far: the whole month in the past, up to today in the current month. */
export function elapsedDays(m: MonthKey, today: ISODate): ISODate[] {
  const end = monthEnd(m) < today ? monthEnd(m) : today;
  const out: ISODate[] = [];
  const [y, mo] = m.split("-").map(Number);
  for (let d = 1; d <= 31; d++) {
    const k = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (k > end || monthOf(k) !== m) break;
    out.push(k);
  }
  return out;
}
