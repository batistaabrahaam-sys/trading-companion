/** One daily OHLC bar. `contract` changes when a continuous futures series rolls. */
export interface Bar {
  date: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  contract?: string | null;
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
}
