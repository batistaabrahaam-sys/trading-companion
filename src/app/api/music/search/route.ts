import { YouTubeError } from "@/lib/knowledge/youtube";
import { normalizeQuery, searchMusic, type SearchScope } from "@/lib/music/search";
import { requireUserIfCloud } from "@/lib/supabase/guard";

/* search.list costs 100 quota units: a light per-IP limit protects the daily quota. */
const WINDOW = 60_000;
const LIMIT = 20;
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  if (list.length >= LIMIT) {
    hits.set(ip, list);
    return true;
  }
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return false;
}

/**
 * GET /api/music/search?q=…&scope=music|all
 * Songs, artists, genres or video titles via the YouTube Data API v3 (key stays on the server).
 */
export async function GET(req: Request) {
  const denied = await requireUserIfCloud();
  if (denied) return denied;
  const sp = new URL(req.url).searchParams;
  const q = normalizeQuery(sp.get("q") ?? "");
  const scope: SearchScope = sp.get("scope") === "all" ? "all" : "music";
  if (q.length < 2) return Response.json({ error: "Escribe al menos 2 caracteres." }, { status: 400 });
  const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return Response.json({ error: "Demasiadas búsquedas seguidas. Espera un minuto." }, { status: 429 });
  try {
    const { tracks, cached } = await searchMusic(q, scope);
    return Response.json({ query: q, scope, tracks, cached }, { headers: { "cache-control": "private, max-age=600" } });
  } catch (e) {
    if (e instanceof YouTubeError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "No se pudo buscar en YouTube." }, { status: 502 });
  }
}
