import { requireUserIfCloud } from "@/lib/supabase/guard";
import { dayRecords, interpret, LOOKBACK, nqStats, tercileBands, volState, vxnStats } from "@/lib/volatility/compute";
import { isPartialSession } from "@/lib/volatility/sessions";
import { loadNq, loadVxn, NQ_SOURCES, nqProvider, nqSessionMode, SESSION_LABEL, sourceInfo, VXN_SOURCE, type Cached } from "@/lib/volatility/sources";
import type { Bar, SourceInfo, VolatilitySnapshot } from "@/lib/volatility/types";

export const dynamic = "force-dynamic";

/* Per-instance request limit per client: the upstream sources are already behind the cache, this only stops abuse of the route. */
const hits = new Map<string, number[]>();
const LIMIT = 30;
function limited(req: Request) {
  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5_000) hits.clear();
  return list.length > LIMIT;
}

const CHART_POINTS = 504; // ~2 trading years

export async function GET(req: Request) {
  if (limited(req)) return Response.json({ error: "Demasiadas consultas. Espera un minuto." }, { status: 429, headers: { "retry-after": "60" } });
  const denied = await requireUserIfCloud();
  if (denied) return denied;

  const provider = nqProvider();
  const [vxnR, nqR] = await Promise.allSettled([loadVxn(), provider ? loadNq(provider) : Promise.resolve(null)]);
  const vxnRes = vxnR.status === "fulfilled" ? vxnR.value : null;
  const nqRes: Cached<Bar[]> | null = nqR.status === "fulfilled" ? nqR.value : null;
  const err = (r: PromiseSettledResult<unknown>) => (r.status === "rejected" ? (r.reason instanceof Error ? r.reason.message : "Fuente no disponible") : null);

  const vxnBars = vxnRes?.value ?? [];
  const nqAll = nqRes?.value ?? [];
  // A session that has not closed (17:00 New York) is never ranked as if it were a full day.
  const partial = nqAll.length && isPartialSession(nqAll[nqAll.length - 1]) ? nqAll[nqAll.length - 1] : null;
  const nqBars = partial ? nqAll.slice(0, -1) : nqAll;

  const vxn = vxnStats(vxnBars);
  const nq = nqStats(nqBars, partial);
  const state = volState(vxn, nq.stats);
  const vxnWindow = vxnBars.slice(-LOOKBACK).map((b) => b.close);

  const sources: SourceInfo[] = [
    sourceInfo(VXN_SOURCE, vxnRes, err(vxnR)),
    provider
      ? sourceInfo(NQ_SOURCES[provider], nqRes, err(nqR) ?? (nqRes && !nq.stats ? "Historial insuficiente para calcular ATR(14) y percentiles." : null))
      : {
          id: "databento",
          name: "Datos de NQ",
          url: NQ_SOURCES.databento.url,
          kind: "Futuros NQ diarios",
          status: "not-configured",
          lastDate: null,
          fetchedAt: null,
          message: "Configura DATABENTO_API_KEY (recomendado) o FMP_API_KEY en el servidor.",
        },
  ];

  const body: VolatilitySnapshot = {
    generatedAt: new Date().toISOString(),
    vxn,
    nq: nq.stats,
    state,
    interpretation: interpret(vxn, nq.stats, state),
    series: {
      vxn: vxnBars.slice(-CHART_POINTS).map((b) => ({ date: b.date, value: b.close })),
      atr: nq.atrSeries.slice(-CHART_POINTS),
      range: nq.rangeSeries.slice(-CHART_POINTS),
    },
    bands: { vxn: tercileBands(vxnWindow), atr: tercileBands(nq.atrWindow) },
    sources,
    days: nq.stats ? dayRecords(nqBars, vxnBars) : [],
    session: provider ? { mode: nqSessionMode(provider), label: SESSION_LABEL[nqSessionMode(provider)] } : null,
  };
  return Response.json(body, { headers: { "cache-control": "private, max-age=60" } });
}
