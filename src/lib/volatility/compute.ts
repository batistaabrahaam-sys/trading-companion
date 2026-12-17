import type { Bar, DayClass, DayRecord, NqStats, SeriesPoint, Trend, VolLevel, VolState, VxnStats } from "./types";

/**
 * Pure statistics for the NQ Volatility Monitor. Every threshold is derived
 * from the series' own history: a value is ranked against the last `LOOKBACK`
 * sessions (≈ 1 trading year) and the state comes from the terciles of that
 * distribution. No fixed VXN/ATR levels are hard-coded.
 */

export const LOOKBACK = 252;
export const ATR_PERIOD = 14;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** True range per bar. On a contract roll the gap to the previous contract is not real movement, so TR = high − low. */
export function trueRanges(bars: Bar[]): number[] {
  return bars.map((b, i) => {
    const hl = b.high - b.low;
    const prev = bars[i - 1];
    if (!prev || (b.contract && prev.contract && b.contract !== prev.contract)) return hl;
    return Math.max(hl, Math.abs(b.high - prev.close), Math.abs(b.low - prev.close));
  });
}

/** Wilder's ATR. NaN until enough bars exist. */
export function wilderAtr(tr: number[], n = ATR_PERIOD): number[] {
  const out = new Array<number>(tr.length).fill(NaN);
  if (tr.length < n) return out;
  let atr = mean(tr.slice(0, n));
  out[n - 1] = atr;
  for (let i = n; i < tr.length; i++) {
    atr = (atr * (n - 1) + tr[i]) / n;
    out[i] = atr;
  }
  return out;
}

/** Percentile rank (0–100) of x within values, ties counted as half. */
export function percentileRank(values: number[], x: number): number {
  if (!values.length) return NaN;
  let below = 0;
  let equal = 0;
  for (const v of values) {
    if (v < x) below++;
    else if (v === x) equal++;
  }
  return ((below + equal / 2) / values.length) * 100;
}

/** Value at quantile q (0–1), linear interpolation. */
export function quantile(values: number[], q: number): number {
  const s = [...values].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const pos = (s.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}

/** Terciles of the historical distribution: bottom third low, middle third medium, top third high. */
export const levelOf = (pct: number): VolLevel => (pct < 100 / 3 ? "low" : pct < 200 / 3 ? "medium" : "high");

export const tercileBands = (values: number[]): [number, number] | null => (values.length >= 30 ? [quantile(values, 1 / 3), quantile(values, 2 / 3)] : null);

export function vxnStats(bars: Bar[], lookback = LOOKBACK): VxnStats | null {
  if (bars.length < 30) return null;
  const closes = bars.map((b) => b.close);
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2] ?? null;
  const window = closes.slice(-lookback);
  const mean20 = mean(closes.slice(-20));
  const c5 = closes.length > 5 ? closes[closes.length - 6] : null;
  const change5dPct = c5 ? ((last.close - c5) / c5) * 100 : null;
  // Rising when both the short-term change and the position vs. its 20-session mean agree; falling when both agree the other way.
  const trend: Trend =
    change5dPct != null && change5dPct > 0 && last.close > mean20 ? "up" : change5dPct != null && change5dPct < 0 && last.close < mean20 ? "down" : "mixed";
  return {
    date: last.date,
    close: last.close,
    prevClose: prev?.close ?? null,
    change: prev ? last.close - prev.close : null,
    changePct: prev ? ((last.close - prev.close) / prev.close) * 100 : null,
    pct: percentileRank(window, last.close),
    mean20,
    change5dPct,
    trend,
    impliedDailyPct: last.close / Math.sqrt(252),
    lookback: window.length,
  };
}

export interface NqComputed {
  stats: NqStats | null;
  atrSeries: SeriesPoint[];
  rangeSeries: SeriesPoint[];
  atrWindow: number[];
}

/**
 * `bars` must be complete sessions, oldest first. `partial` is today's unfinished bar, if any:
 * it is shown but never ranked, so an hour-old session never looks "quiet".
 */
export function nqStats(bars: Bar[], partial: Bar | null = null, lookback = LOOKBACK): NqComputed {
  const empty: NqComputed = { stats: null, atrSeries: [], rangeSeries: [], atrWindow: [] };
  if (bars.length < ATR_PERIOD + 30) return empty;
  const tr = trueRanges(bars);
  const atr = wilderAtr(tr);
  const ranges = bars.map((b) => b.high - b.low);
  const atrSeries = bars.map((b, i) => ({ date: b.date, value: atr[i] })).filter((p) => Number.isFinite(p.value));
  const rangeSeries = bars.map((b, i) => ({ date: b.date, value: ranges[i] }));
  const atrWindow = atrSeries.slice(-lookback).map((p) => p.value);
  const rangeWindow = ranges.slice(-lookback);
  const last = bars[bars.length - 1];
  const curAtr = atr[atr.length - 1];
  const atrAvg = mean(atrWindow);
  const range = last.high - last.low;
  return {
    atrSeries,
    rangeSeries,
    atrWindow,
    stats: {
      date: last.date,
      high: last.high,
      low: last.low,
      close: last.close,
      range,
      rangePctOfClose: (range / last.close) * 100,
      rangePct: percentileRank(rangeWindow, range),
      atr: curAtr,
      atrAvg,
      atrRatio: curAtr / atrAvg,
      atrPct: percentileRank(atrWindow, curAtr),
      rangeVsAtr: range / curAtr,
      lookback: atrWindow.length,
      partial: partial ? { date: partial.date, range: partial.high - partial.low } : null,
    },
  };
}

/** Range classes for the history treemap: terciles of the trailing year, with the top decile split out as "extreme". */
export const dayClassOf = (pct: number): DayClass => (pct < 100 / 3 ? "low" : pct < 200 / 3 ? "normal" : pct < 90 ? "high" : "extreme");

export const HISTORY_DAYS = 90;

/**
 * Per-session records for the last `count` complete sessions. Each range is
 * ranked against the `lookback` sessions that end on that day (itself included),
 * i.e. against the history that existed at the time, never against later data.
 * Sessions with fewer than 30 earlier sessions to compare against are left out.
 */
export function dayRecords(bars: Bar[], vxnBars: Bar[] = [], count = HISTORY_DAYS, lookback = LOOKBACK): DayRecord[] {
  if (bars.length < 30) return [];
  const atr = wilderAtr(trueRanges(bars));
  const ranges = bars.map((b) => b.high - b.low);
  const vxn = new Map(vxnBars.map((b) => [b.date, b.close]));
  const out: DayRecord[] = [];
  for (let i = Math.max(29, bars.length - count); i < bars.length; i++) {
    const b = bars[i];
    const window = ranges.slice(Math.max(0, i - lookback + 1), i + 1);
    const range = ranges[i];
    const pct = percentileRank(window, range);
    const prev = ranges.slice(Math.max(0, i - 20), i);
    const avg20 = prev.length === 20 ? mean(prev) : null;
    out.push({
      date: b.date,
      open: b.open,
      high: b.high,
      low: b.low,
      close: b.close,
      range,
      rangePctOfClose: (range / b.close) * 100,
      atr: Number.isFinite(atr[i]) ? atr[i] : null,
      pct,
      cls: dayClassOf(pct),
      avg20,
      vsAvg20: avg20 ? (range / avg20 - 1) * 100 : null,
      vxn: vxn.get(b.date) ?? null,
      hours: b.hours ?? null,
      roll: !!b.roll,
      lookback: window.length,
    });
  }
  return out;
}

/** Composite state: mean of the implied (VXN) and realised (ATR) percentiles that are available. */
export function volState(vxn: VxnStats | null, nq: NqStats | null): VolState | null {
  const parts: { k: "vxn" | "atr"; p: number }[] = [];
  if (vxn) parts.push({ k: "vxn", p: vxn.pct });
  if (nq) parts.push({ k: "atr", p: nq.atrPct });
  if (!parts.length) return null;
  const pct = mean(parts.map((x) => x.p));
  return { level: levelOf(pct), pct, basis: parts.map((x) => x.k) };
}

const LEVEL_WORD: Record<VolLevel, string> = { low: "baja", medium: "media", high: "alta" };
const fmt = (n: number, d = 2) => n.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const ord = (p: number) => `percentil ${Math.round(p)}`;

/** Plain-language reading of the numbers. Describes volatility only — never the direction of the market. */
export function interpret(vxn: VxnStats | null, nq: NqStats | null, state: VolState | null): string[] {
  const out: string[] = [];
  if (vxn) {
    const lvl = levelOf(vxn.pct);
    out.push(
      `El VXN está en ${fmt(vxn.close)} (${ord(vxn.pct)} del último año): las opciones del Nasdaq-100 descuentan una volatilidad ${LEVEL_WORD[lvl]} respecto a su historia reciente. ` +
        `Equivale a un movimiento esperado de ±${fmt(vxn.impliedDailyPct)} % al día (una desviación típica), sin indicar dirección.`,
    );
    if (vxn.trend === "up")
      out.push(
        `Las expectativas de volatilidad están aumentando: el VXN ${vxn.change5dPct != null ? `subió ${fmt(vxn.change5dPct, 1)} % en 5 sesiones y ` : ""}está por encima de su media de 20 sesiones (${fmt(vxn.mean20)}).`,
      );
    else if (vxn.trend === "down")
      out.push(
        `Las expectativas de volatilidad están disminuyendo: el VXN ${vxn.change5dPct != null ? `bajó ${fmt(Math.abs(vxn.change5dPct), 1)} % en 5 sesiones y ` : ""}está por debajo de su media de 20 sesiones (${fmt(vxn.mean20)}).`,
      );
    else
      out.push(
        `Las expectativas de volatilidad no muestran una tendencia clara: el cambio de 5 sesiones y la media de 20 sesiones (${fmt(vxn.mean20)}) apuntan en direcciones distintas.`,
      );
  }
  if (nq) {
    const side = nq.rangePct >= 50 ? "por encima" : "por debajo";
    out.push(
      `El último rango diario de NQ (${fmt(nq.range, 2)} pts, ${fmt(nq.rangePctOfClose)} % del precio) está ${side} de su comportamiento habitual: ${ord(nq.rangePct)} del último año.`,
    );
    out.push(
      `El ATR(14) es ${fmt(nq.atr, 2)} pts, ${fmt(nq.atrRatio)}× su media anual (${fmt(nq.atrAvg, 2)} pts; ${ord(nq.atrPct)}): la volatilidad realizada es ${LEVEL_WORD[levelOf(nq.atrPct)]}.`,
    );
  }
  if (vxn && nq) {
    const gap = vxn.pct - nq.atrPct;
    if (Math.abs(gap) >= 100 / 3)
      out.push(
        gap > 0
          ? "El mercado de opciones espera más movimiento del que NQ está haciendo ahora (volatilidad implícita por encima de la realizada)."
          : "NQ se está moviendo más de lo que descuentan las opciones (volatilidad realizada por encima de la implícita).",
      );
  }
  if (state)
    out.push(
      `Entorno global: volatilidad ${LEVEL_WORD[state.level]} (${ord(state.pct)} combinado${state.basis.length === 1 ? `, solo con ${state.basis[0] === "vxn" ? "VXN" : "ATR de NQ"}` : ""}). Describe cuánto se mueve el mercado, no hacia dónde.`,
    );
  return out;
}

/* ------------------------------ parsing helpers ------------------------------ */

/** Cboe daily prices CSV: DATE(MM/DD/YYYY),OPEN,HIGH,LOW,CLOSE */
export function parseCboeCsv(csv: string): Bar[] {
  const lines = csv.trim().split(/\r?\n/);
  const head =
    lines
      .shift()
      ?.toUpperCase()
      .split(",")
      .map((s) => s.trim()) ?? [];
  const ix = (k: string) => head.indexOf(k);
  const [d, o, h, l, c] = ["DATE", "OPEN", "HIGH", "LOW", "CLOSE"].map(ix);
  if (d < 0 || c < 0) throw new Error("Formato de CSV de Cboe inesperado");
  const bars: Bar[] = [];
  for (const line of lines) {
    const f = line.split(",");
    const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(f[d]?.trim() ?? "");
    const close = Number(f[c]);
    if (!m || !Number.isFinite(close) || close <= 0) continue;
    const num = (i: number) => (i >= 0 && Number.isFinite(Number(f[i])) && Number(f[i]) > 0 ? Number(f[i]) : close);
    bars.push({ date: `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`, open: num(o), high: num(h), low: num(l), close });
  }
  return bars.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Daily futures bars stamped by UTC day include a short Sunday-evening bar (the
 * weekly open). It is merged into Monday so it does not count as a session.
 */
export function mergeWeekendBars(bars: Bar[]): Bar[] {
  const out: Bar[] = [];
  const st: { carry: Bar | null } = { carry: null };
  for (const b of bars) {
    const dow = new Date(`${b.date}T00:00:00Z`).getUTCDay();
    const c = st.carry;
    if (dow === 0 || dow === 6) {
      st.carry = c ? { ...c, high: Math.max(c.high, b.high), low: Math.min(c.low, b.low), close: b.close, contract: b.contract } : b;
      continue;
    }
    if (c && (!c.contract || !b.contract || c.contract === b.contract)) {
      out.push({ ...b, open: c.open, high: Math.max(c.high, b.high), low: Math.min(c.low, b.low) });
    } else out.push(b);
    st.carry = null;
  }
  if (st.carry) out.push(st.carry);
  return out;
}
