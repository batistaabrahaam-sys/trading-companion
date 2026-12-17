import "server-only";
import { mergeWeekendBars, parseCboeCsv } from "./compute";
import { aggregateSessions, parseDatabentoHours } from "./sessions";
import type { Bar, SourceInfo } from "./types";

/**
 * Data sources for the NQ Volatility Monitor. Server-only: API keys never leave
 * the server. Every upstream call goes through `cached`, so no matter how many
 * people open the app, each source is queried at most once per TTL per server
 * instance (and once per TTL per edge location when the Cache API exists).
 */

const UA = "TradingCompanion/1.0 (volatility monitor)";
const DAY = 86_400_000;

/* ---------------------------------- cache ---------------------------------- */

interface Entry<T> {
  value?: T;
  fetchedAt?: number;
  errorAt?: number;
  error?: string;
}
const mem = new Map<string, Entry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();
const RETRY_AFTER_ERROR = 2 * 60_000;
const MAX_STALE = 3 * DAY;

type EdgeCache = { match(k: string): Promise<Response | undefined>; put(k: string, r: Response): Promise<void> };
const edge = (): EdgeCache | null => {
  const c = (globalThis as { caches?: { default?: EdgeCache } }).caches;
  return c?.default ?? null;
};
const edgeKey = (key: string) => `https://tc-cache.internal/volatility/${encodeURIComponent(key)}`;

export interface Cached<T> {
  value: T;
  fetchedAt: string;
  /** served from an older copy because the source failed just now */
  stale: boolean;
  error: string | null;
}

export class SourceError extends Error {}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<Cached<T>> {
  const now = Date.now();
  const e = (mem.get(key) ?? {}) as Entry<T>;
  const ok = (v: T, at: number, stale = false, error: string | null = null): Cached<T> => ({ value: v, fetchedAt: new Date(at).toISOString(), stale, error });
  if (e.value !== undefined && e.fetchedAt && now - e.fetchedAt < ttlMs) return ok(e.value, e.fetchedAt);

  const ec = edge();
  if (ec) {
    try {
      const hit = await ec.match(edgeKey(key));
      if (hit) {
        const body = (await hit.json()) as { at: number; value: T };
        if (now - body.at < ttlMs) {
          mem.set(key, { value: body.value, fetchedAt: body.at });
          return ok(body.value, body.at);
        }
      }
    } catch {
      /* cache miss */
    }
  }

  // After a failure, do not hammer the source: serve the last good copy until the retry window passes.
  if (e.errorAt && now - e.errorAt < RETRY_AFTER_ERROR) {
    if (e.value !== undefined && e.fetchedAt && now - e.fetchedAt < MAX_STALE) return ok(e.value, e.fetchedAt, true, e.error ?? null);
    throw new SourceError(e.error ?? "Fuente no disponible");
  }

  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = load();
    inflight.set(key, p);
    p.finally(() => inflight.delete(key)).catch(() => {});
  }
  try {
    const value = await p;
    const at = Date.now();
    mem.set(key, { value, fetchedAt: at });
    if (ec) {
      void ec
        .put(
          edgeKey(key),
          new Response(JSON.stringify({ at, value }), {
            headers: { "content-type": "application/json", "cache-control": `max-age=${Math.ceil(ttlMs / 1000)}` },
          }),
        )
        .catch(() => {});
    }
    return ok(value, at);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    mem.set(key, { ...e, errorAt: Date.now(), error: msg });
    if (e.value !== undefined && e.fetchedAt && now - e.fetchedAt < MAX_STALE) return ok(e.value, e.fetchedAt, true, msg);
    throw new SourceError(msg);
  }
}

export async function get(url: string, init: RequestInit = {}, label: string): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { "user-agent": UA, ...(init.headers ?? {}) }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new SourceError(`No se pudo conectar con ${label}.`);
  }
  return res;
}

/* ------------------------------ VXN · Cboe ------------------------------ */

const CBOE_VXN = process.env.VXN_HISTORY_URL || "https://cdn.cboe.com/api/global/us_indices/daily_prices/VXN_History.csv";

export const VXN_SOURCE = {
  id: "cboe-vxn" as const,
  name: "Cboe Global Markets · VXN",
  url: "https://www.cboe.com/tradable-products/vix/vix-historical-data/",
  kind: "Cierre diario oficial (no es tiempo real)",
};

export async function loadVxn(): Promise<Cached<Bar[]>> {
  return cached("vxn", 15 * 60_000, async () => {
    const res = await get(CBOE_VXN, { headers: { accept: "text/csv" } }, "Cboe");
    if (!res.ok) throw new SourceError(`Cboe respondió ${res.status}.`);
    const text = await res.text();
    if (!/^\s*DATE\s*,/i.test(text)) throw new SourceError("Cboe no devolvió el CSV esperado.");
    const bars = parseCboeCsv(text);
    if (bars.length < 300) throw new SourceError("El histórico de VXN de Cboe llegó incompleto.");
    return bars.slice(-800);
  });
}

/* ------------------------------ NQ providers ------------------------------ */

export type NqProvider = "databento" | "fmp";

export function nqProvider(): NqProvider | null {
  const forced = process.env.NQ_DATA_PROVIDER?.toLowerCase();
  if (forced === "databento" && process.env.DATABENTO_API_KEY) return "databento";
  if (forced === "fmp" && process.env.FMP_API_KEY) return "fmp";
  if (process.env.DATABENTO_API_KEY) return "databento";
  if (process.env.FMP_API_KEY) return "fmp";
  return null;
}

export const NQ_SOURCES: Record<NqProvider, { id: NqProvider; name: string; url: string; kind: string }> = {
  databento: {
    id: "databento",
    name: "Databento · CME Globex (NQ, contrato front por volumen)",
    url: "https://databento.com/catalog/cme/GLBX.MDP3/futures/NQ",
    kind: "Barras OHLC históricas de CME Globex",
  },
  fmp: {
    id: "fmp",
    name: "Financial Modeling Prep · NQUSD",
    url: "https://site.financialmodelingprep.com/developer/docs/stable/commodities-historical-price-eod-full",
    kind: "Barras diarias de fin de sesión",
  },
};

const startDate = (days = 820) => new Date(Date.now() - days * DAY).toISOString().slice(0, 10);
const csvRows = (text: string) => {
  const lines = text.trim().split(/\r?\n/);
  const head = (lines.shift() ?? "").split(",").map((s) => s.trim().toLowerCase());
  return lines.map((l) => {
    const f = l.split(",");
    return Object.fromEntries(head.map((h, i) => [h, f[i]?.trim() ?? ""]));
  });
};

/**
 * Databento serves NQ two ways here:
 *  - "cme" (default): hourly bars grouped into CME Globex sessions (18:00–17:00 New York),
 *    so every range is exactly one trading session and the Sunday open joins Monday.
 *  - "daily" (NQ_SESSION_BARS=daily): Databento's daily bars, which are cut at 00:00 UTC.
 * FMP only offers daily bars.
 */
export function nqSessionMode(provider: NqProvider): "cme" | "daily" {
  return provider === "databento" && (process.env.NQ_SESSION_BARS || "").toLowerCase() !== "daily" ? "cme" : "daily";
}

export const SESSION_LABEL = {
  cme: "Sesiones CME Globex (18:00–17:00 hora de Nueva York), agregadas de barras de 1 hora",
  daily: "Barras diarias del proveedor",
} as const;

/** ~1 trading year for the percentiles, plus ATR warm-up, plus margin for holidays. */
const HOURLY_HISTORY_DAYS = 440;

async function loadDatabento(): Promise<Bar[]> {
  const key = process.env.DATABENTO_API_KEY!;
  const base = (process.env.DATABENTO_API_BASE_URL || "https://hist.databento.com").replace(/\/+$/, "");
  const hourly = nqSessionMode("databento") === "cme";
  const qs = new URLSearchParams({
    dataset: "GLBX.MDP3",
    symbols: "NQ.v.0",
    stype_in: "continuous",
    schema: hourly ? "ohlcv-1h" : "ohlcv-1d",
    start: hourly ? startDate(HOURLY_HISTORY_DAYS) : startDate(),
    encoding: "csv",
    pretty_px: "true",
    pretty_ts: "true",
    map_symbols: "true",
  });
  const res = await get(`${base}/v0/timeseries.get_range?${qs}`, { headers: { authorization: `Basic ${btoa(`${key}:`)}`, accept: "text/csv" } }, "Databento");
  if (res.status === 401 || res.status === 403)
    throw new SourceError("Databento rechazó la clave DATABENTO_API_KEY (o la cuenta no tiene acceso a CME Globex).");
  if (res.status === 402) throw new SourceError("La cuenta de Databento no tiene saldo o crédito disponible.");
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 160).replace(/\s+/g, " ");
    throw new SourceError(`Databento respondió ${res.status}${detail ? `: ${detail}` : ""}.`);
  }
  const text = await res.text();
  if (!hourly) return parseDatabentoDaily(text);
  try {
    return aggregateSessions(parseDatabentoHours(text));
  } catch (e) {
    throw new SourceError(e instanceof Error ? e.message : "Databento devolvió datos ilegibles.");
  }
}

const validPx = (...n: number[]) => n.every((x) => Number.isFinite(x) && x > 0);

function parseDatabentoDaily(text: string): Bar[] {
  const bars = csvRows(text)
    .map((r) => ({
      date: (r.ts_event || "").slice(0, 10),
      open: Number(r.open),
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      contract: r.symbol || r.instrument_id || null,
    }))
    .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.date) && validPx(b.open, b.high, b.low, b.close))
    .sort((a, b) => a.date.localeCompare(b.date));
  return mergeWeekendBars(bars);
}

async function loadFmp(): Promise<Bar[]> {
  const key = process.env.FMP_API_KEY!;
  const base = (process.env.FMP_API_BASE_URL || "https://financialmodelingprep.com").replace(/\/+$/, "");
  const qs = new URLSearchParams({ symbol: process.env.FMP_NQ_SYMBOL || "NQUSD", from: startDate(), apikey: key });
  const res = await get(`${base}/stable/historical-price-eod/full?${qs}`, { headers: { accept: "application/json" } }, "Financial Modeling Prep");
  const body = (await res.json().catch(() => null)) as unknown;
  if (res.status === 401 || res.status === 403) throw new SourceError("Financial Modeling Prep rechazó FMP_API_KEY o tu plan no incluye este símbolo.");
  if (res.status === 429) throw new SourceError("Se agotó el límite diario de Financial Modeling Prep.");
  if (!res.ok) throw new SourceError(`Financial Modeling Prep respondió ${res.status}.`);
  const list = Array.isArray(body) ? body : ((body as { historical?: unknown[] } | null)?.historical ?? null);
  if (!Array.isArray(list)) {
    const msg = (body as { "Error Message"?: string } | null)?.["Error Message"];
    throw new SourceError(msg ? `Financial Modeling Prep: ${msg.slice(0, 160)}` : "Financial Modeling Prep no devolvió datos para NQ.");
  }
  return (list as Record<string, unknown>[])
    .map((r) => ({
      date: String(r.date ?? "").slice(0, 10),
      open: Number(r.open),
      high: Number(r.high),
      low: Number(r.low),
      close: Number(r.close),
      contract: null,
    }))
    .filter((b) => /^\d{4}-\d{2}-\d{2}$/.test(b.date) && validPx(b.open, b.high, b.low, b.close))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function loadNq(provider: NqProvider): Promise<Cached<Bar[]>> {
  return cached(`nq:${provider}:${nqSessionMode(provider)}`, 30 * 60_000, async () => {
    const bars = provider === "databento" ? await loadDatabento() : await loadFmp();
    if (bars.length < 60) throw new SourceError("El proveedor devolvió muy pocas sesiones de NQ.");
    return bars;
  });
}

/* ---------------------------- freshness helpers ---------------------------- */

/** Last weekday on or before `now` (UTC date), minus `back` weekdays. */
function weekdaysBack(now: Date, back: number) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  let left = back;
  while (left > 0 || d.getUTCDay() === 0 || d.getUTCDay() === 6) {
    d.setUTCDate(d.getUTCDate() - 1);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
}

/** Daily data is "stale" when the last bar is older than ~2 trading days (allows for the close not yet published and one holiday). */
export const isStale = (lastDate: string, now = new Date()) => lastDate < weekdaysBack(now, 2);

export function sourceInfo(
  meta: { id: SourceInfo["id"]; name: string; url: string; kind: string },
  r: Cached<Bar[]> | null,
  error: string | null,
  configured = true,
): SourceInfo {
  if (!configured) return { ...meta, status: "not-configured", lastDate: null, fetchedAt: null, message: error };
  if (!r) return { ...meta, status: "unavailable", lastDate: null, fetchedAt: null, message: error };
  const lastDate = r.value[r.value.length - 1]?.date ?? null;
  const stale = r.stale || (lastDate ? isStale(lastDate) : true);
  return { ...meta, status: stale ? "stale" : "ok", lastDate, fetchedAt: r.fetchedAt, message: r.error };
}
