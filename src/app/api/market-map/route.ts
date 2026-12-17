import { requireUserIfCloud } from "@/lib/supabase/guard";
import { loadMarketMap, MARKET_SOURCE, marketConfigured } from "@/lib/market/sources";
import type { MarketMapSnapshot, Universe } from "@/lib/market/types";

export const dynamic = "force-dynamic";

const hits = new Map<string, number[]>();
function limited(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5_000) hits.clear();
  return list.length > 30;
}

export async function GET(req: Request) {
  if (limited(req)) return Response.json({ error: "Demasiadas consultas. Espera un minuto." }, { status: 429, headers: { "retry-after": "60" } });
  const denied = await requireUserIfCloud();
  if (denied) return denied;
  const universe: Universe = new URL(req.url).searchParams.get("universe") === "ndx" ? "ndx" : "sp500";
  const base = { universe, generatedAt: new Date().toISOString(), quoteTime: null, stocks: [], missing: [] };

  if (!marketConfigured()) {
    const body: MarketMapSnapshot = {
      ...base,
      source: { ...MARKET_SOURCE, status: "not-configured", fetchedAt: null, message: "Configura FMP_API_KEY en el servidor para ver el mapa de acciones." },
    };
    return Response.json(body, { headers: { "cache-control": "private, max-age=60" } });
  }
  try {
    const m = await loadMarketMap(universe);
    const body: MarketMapSnapshot = {
      ...base,
      quoteTime: m.quoteTime,
      stocks: m.stocks,
      missing: m.missing,
      source: { ...MARKET_SOURCE, status: m.quotes.stale ? "stale" : "ok", fetchedAt: m.quotes.fetchedAt, message: m.quotes.error },
    };
    return Response.json(body, { headers: { "cache-control": "private, max-age=30" } });
  } catch (e) {
    const body: MarketMapSnapshot = {
      ...base,
      source: { ...MARKET_SOURCE, status: "unavailable", fetchedAt: null, message: e instanceof Error ? e.message : "Fuente no disponible" },
    };
    return Response.json(body, { status: 200, headers: { "cache-control": "no-store" } });
  }
}
