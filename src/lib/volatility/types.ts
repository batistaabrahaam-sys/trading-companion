/** One daily OHLC bar. `contract` changes when a continuous futures series rolls. */
export interface Bar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  contract?: string | null;
  /** hourly bars that made up the session (session-aggregated sources only) */
  hours?: number;
  /** end (ms, UTC) of the last hourly bar in the session (session-aggregated sources only) */
  lastTs?: number;
  /** the continuous series switched contract inside this session; only the new contract's hours are counted */
  roll?: boolean;
}

export type VolLevel = "low" | "medium" | "high";
export type Trend = "up" | "down" | "mixed";

export interface VxnStats {
  date: string;
  close: number;
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  /** percentile rank of today's close within the lookback window (0–100) */
  pct: number;
  mean20: number;
  change5dPct: number | null;
  trend: Trend;
  /** 1-sigma daily move implied by the VXN (annualised % / √252) */
  impliedDailyPct: number;
  lookback: number;
}

export interface NqStats {
  date: string;
  high: number;
  low: number;
  close: number;
  range: number;
  rangePctOfClose: number;
  /** percentile of the last daily range within the lookback window */
  rangePct: number;
  atr: number;
  atrAvg: number;
  atrRatio: number;
  /** percentile of the current ATR(14) within the lookback window */
  atrPct: number;
  rangeVsAtr: number;
  lookback: number;
  /** the bar for the current, unfinished session (not used for statistics) */
  partial: { date: string; range: number } | null;
}

export interface VolState {
  level: VolLevel;
  /** composite percentile (mean of the available percentiles) */
  pct: number;
  basis: ("vxn" | "atr")[];
}

export interface SeriesPoint {
  date: string;
  value: number;
}

/** Class of one session's range against the history before it: terciles, plus the top decile as "extreme". */
export type DayClass = "low" | "normal" | "high" | "extreme";

/** One complete NQ session, as shown in the Volatility History treemap. */
export interface DayRecord {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** high − low, points */
  range: number;
  rangePctOfClose: number;
  /** Wilder ATR(14) as of that session's close */
  atr: number | null;
  /** percentile rank of the range within the `lookback` sessions ending that day */
  pct: number;
  cls: DayClass;
  /** mean range of the 20 sessions before this one */
  avg20: number | null;
  /** (range / avg20 − 1) × 100 */
  vsAvg20: number | null;
  /** VXN close on the same date, if published */
  vxn: number | null;
  /** hourly bars in the session (CME session mode only); fewer than ~20 means an abbreviated session */
  hours: number | null;
  /** contract roll inside the session: the range covers only the hours of the new contract */
  roll: boolean;
  lookback: number;
}

export interface SessionInfo {
  /** "cme": hourly bars grouped into CME Globex sessions (18:00–17:00 ET); "daily": the provider's daily bars */
  mode: "cme" | "daily";
  label: string;
}

export interface SourceInfo {
  id: "cboe-vxn" | "databento" | "fmp";
  name: string;
  url: string;
  /** what the data is (e.g. "Cierre diario oficial") */
  kind: string;
  status: "ok" | "stale" | "unavailable" | "not-configured";
  lastDate: string | null;
  fetchedAt: string | null;
  message: string | null;
}

export interface VolatilitySnapshot {
  generatedAt: string;
  vxn: VxnStats | null;
  nq: NqStats | null;
  state: VolState | null;
  interpretation: string[];
  series: { vxn: SeriesPoint[]; atr: SeriesPoint[]; range: SeriesPoint[] };
  /** tercile boundaries (33.3 / 66.7 percentiles) of each series over the lookback, for the chart bands */
  bands: { vxn: [number, number] | null; atr: [number, number] | null };
  sources: SourceInfo[];
  /** the last complete NQ sessions (up to 90), oldest first, for the treemap */
  days: DayRecord[];
  session: SessionInfo | null;
}
