import type { Bar } from "./types";

/**
 * CME Globex session calendar for equity-index futures (NQ).
 *
 * A session opens at 18:00 New York time and closes at 17:00 the next day; it
 * is named after the day it closes. Sunday evening's open therefore belongs to
 * Monday's session, and the hour between 17:00 and 18:00 is the daily break.
 *
 * The US daylight-saving rule is computed arithmetically (second Sunday of
 * March → first Sunday of November, both at 02:00 local) instead of through
 * Intl time-zone data, which keeps this cheap enough for a Worker.
 */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Day of month of the n-th Sunday of a month (UTC calendar). */
const nthSunday = (y: number, m: number, n: number) => 1 + ((7 - new Date(Date.UTC(y, m, 1)).getUTCDay()) % 7) + 7 * (n - 1);

/** New York's UTC offset in hours (−4 in summer, −5 in winter) at a UTC instant. */
export function nyOffsetHours(ms: number): number {
  const y = new Date(ms).getUTCFullYear();
  const start = Date.UTC(y, 2, nthSunday(y, 2, 2), 7); // 02:00 EST
  const end = Date.UTC(y, 10, nthSunday(y, 10, 1), 6); // 02:00 EDT
  return ms >= start && ms < end ? -4 : -5;
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Session (trading date, YYYY-MM-DD) that the instant `ms` belongs to. */
export function sessionDateOf(ms: number): string {
  const ny = ms + nyOffsetHours(ms) * HOUR;
  const d = new Date(ny);
  let day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  if (d.getUTCHours() >= 18) day += DAY;
  const dow = new Date(day).getUTCDay();
  if (dow === 6)
    day += 2 * DAY; // nothing should trade Friday evening; if it does, it belongs to Monday
  else if (dow === 0) day += DAY;
  return iso(day);
}

/** UTC instant at which the session named `date` closes (17:00 New York). */
export function sessionEndMs(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const approx = Date.UTC(y, m - 1, d, 21);
  return Date.UTC(y, m - 1, d, 17) - nyOffsetHours(approx) * HOUR;
}

/** One hourly bar: `ts` is the bar's start (ms, UTC). */
export interface HourBar {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
  contract: string | null;
}

/**
 * Groups hourly bars into CME sessions. On a roll day the continuous series can
 * switch contract mid-session; only the bars of the session's final contract
 * are kept, so a session never mixes two price levels.
 */
export function aggregateSessions(hours: HourBar[]): Bar[] {
  const sorted = [...hours].sort((a, b) => a.ts - b.ts);
  const groups = new Map<string, HourBar[]>();
  for (const h of sorted) {
    const k = sessionDateOf(h.ts);
    const g = groups.get(k);
    if (g) g.push(h);
    else groups.set(k, [h]);
  }
  const out: Bar[] = [];
  for (const [date, g] of groups) {
    const contract = g[g.length - 1].contract;
    const bars = contract ? g.filter((h) => h.contract === contract) : g;
    let high = -Infinity;
    let low = Infinity;
    for (const b of bars) {
      if (b.high > high) high = b.high;
      if (b.low < low) low = b.low;
    }
    out.push({
      date,
      open: bars[0].open,
      high,
      low,
      close: bars[bars.length - 1].close,
      contract,
      hours: bars.length,
      lastTs: bars[bars.length - 1].ts + HOUR,
      roll: bars.length < g.length,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Hourly CSV, parsed by column index (thousands of rows: no per-row objects). */
export function parseDatabentoHours(text: string): HourBar[] {
  const lines = text.split("\n");
  const head = (lines[0] ?? "").trim().toLowerCase().split(",");
  const [ts, o, h, l, c, sym, iid] = ["ts_event", "open", "high", "low", "close", "symbol", "instrument_id"].map((k) => head.indexOf(k));
  if (ts < 0 || h < 0 || l < 0) throw new Error("Databento devolvió un formato de datos inesperado.");
  const out: HourBar[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const f = line.split(",");
    const t = Date.parse(f[ts].length > 19 ? `${f[ts].slice(0, 19)}Z` : f[ts]);
    const bar = { ts: t, open: +f[o], high: +f[h], low: +f[l], close: +f[c], contract: (sym >= 0 && f[sym]?.trim()) || (iid >= 0 && f[iid]?.trim()) || null };
    if (Number.isFinite(t) && [bar.open, bar.high, bar.low, bar.close].every((x) => Number.isFinite(x) && x > 0)) out.push(bar);
  }
  return out;
}

/** Regular NQ session length; shorter ones are holiday or early-close sessions. */
export const FULL_SESSION_HOURS = 23;

/**
 * Whether the last bar is an unfinished session: the session has not closed
 * yet, or (for hourly data) it closed recently and its final hour has not been
 * published. Such a bar is shown as "in progress" and never ranked.
 */
export function isPartialSession(bar: Bar, now = Date.now()): boolean {
  const end = sessionEndMs(bar.date);
  if (now < end) return true;
  return bar.lastTs != null && bar.lastTs < end && now < end + 6 * HOUR;
}
