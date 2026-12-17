import "server-only";
import { cached, get, SourceError, type Cached } from "@/lib/volatility/sources";
import type { MapStock, Universe } from "./types";

/**
 * Market map data from Financial Modeling Prep (FMP_API_KEY, server only):
 * the index constituents (sector and industry) and one batch of quotes
 * (price, change, market cap). Constituents change rarely and are cached for
 * a day; quotes for a minute, shared by every visitor.
 */

export const MARKET_SOURCE = {
  name: "Financial Modeling Prep · cotizaciones y constituyentes",
  url: "https://site.financialmodelingprep.com/developer/docs",
};

const base = () => (process.env.FMP_API_BASE_URL || "https://financialmodelingprep.com").replace(/\/+$/, "");
export const marketConfigured = () => !!process.env.FMP_API_KEY;

interface Constituent {
  symbol: string;
  name: string;
  sector: string;
  industry: string;
}

async function fmp(path: string, params: Record<string, string>): Promise<unknown> {
  const qs = new URLSearchParams({ ...params, apikey: process.env.FMP_API_KEY! });
  const res = await get(`${base()}${path}?${qs}`, { headers: { accept: "application/json" } }, "Financial Modeling Prep");
  const body = (await res.json().catch(() => null)) as unknown;
  if (res.status === 401 || res.status === 403 || res.status === 402)
    throw new SourceError("Financial Modeling Prep rechazó FMP_API_KEY o tu plan no incluye cotizaciones en lote / constituyentes de índices.");
  if (res.status === 429) throw new SourceError("Se agotó el límite de consultas de Financial Modeling Prep.");
  if (!res.ok) throw new SourceError(`Financial Modeling Prep respondió ${res.status}.`);
  if (!Array.isArray(body)) {
    const msg = (body as { "Error Message"?: string } | null)?.["Error Message"];
    throw new SourceError(msg ? `Financial Modeling Prep: ${msg.slice(0, 180)}` : "Financial Modeling Prep devolvió un formato inesperado.");
  }
  return body;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN);

async function loadConstituents(u: Universe): Promise<Cached<Constituent[]>> {
  return cached(`market:constituents:${u}`, 24 * 3_600_000, async () => {
    const rows = (await fmp(u === "sp500" ? "/stable/sp500-constituent" : "/stable/nasdaq-constituent", {})) as Record<string, unknown>[];
    const list = rows
      .map((r) => ({
        symbol: str(r.symbol),
        name: str(r.name),
        sector: str(r.sector) || "Otros",
        industry: str(r.subSector) || str(r.industry) || str(r.sector) || "Otros",
      }))
      .filter((c) => /^[A-Z][A-Z0-9.\-]{0,9}$/.test(c.symbol));
    if (list.length < (u === "sp500" ? 400 : 80)) throw new SourceError("La lista de constituyentes del índice llegó incompleta.");
    return list;
  });
}

const CHUNK = 120;

async function loadQuotes(u: Universe, symbols: string[]) {
  return cached(`market:quotes:${u}`, 60_000, async () => {
    const chunks: string[][] = [];
    for (let i = 0; i < symbols.length; i += CHUNK) chunks.push(symbols.slice(i, i + CHUNK));
    const parts = await Promise.all(chunks.map((c) => fmp("/stable/batch-quote", { symbols: c.join(",") }) as Promise<Record<string, unknown>[]>));
    const quotes: Record<string, { price: number; changePct: number; cap: number; ts: number | null }> = {};
    for (const r of parts.flat()) {
      const s = str(r.symbol);
      const price = num(r.price);
      const prev = num(r.previousClose);
      let changePct = num(r.changePercentage ?? r.changesPercentage);
      if (!Number.isFinite(changePct) && Number.isFinite(prev) && prev > 0) changePct = ((price - prev) / prev) * 100;
      const ts = num(r.timestamp);
      if (s) quotes[s] = { price, changePct, cap: num(r.marketCap), ts: Number.isFinite(ts) ? ts * 1000 : null };
    }
    return quotes;
  });
}

export async function loadMarketMap(u: Universe) {
  const cons = await loadConstituents(u);
  const q = await loadQuotes(
    u,
    cons.value.map((c) => c.symbol),
  );
  const stocks: MapStock[] = [];
  const missing: string[] = [];
  let latest = 0;
  for (const c of cons.value) {
    const x = q.value[c.symbol];
    if (!x || !(x.cap > 0) || !(x.price > 0) || !Number.isFinite(x.changePct)) {
      missing.push(c.symbol);
      continue;
    }
    if (x.ts && x.ts > latest) latest = x.ts;
    stocks.push({ symbol: c.symbol, name: c.name, sector: c.sector, industry: c.industry, cap: x.cap, price: x.price, changePct: x.changePct });
  }
  if (stocks.length < cons.value.length / 2) throw new SourceError("Financial Modeling Prep no devolvió cotizaciones para la mayoría del índice.");
  return { stocks, missing, quoteTime: latest ? new Date(latest).toISOString() : null, quotes: q };
}
