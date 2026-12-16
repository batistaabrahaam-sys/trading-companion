import { getChannel, YouTubeError } from "@/lib/knowledge/youtube";
import { requireUserIfCloud } from "@/lib/supabase/guard";

/** GET /api/knowledge/channel?q=@Michonq — official channel profile from YouTube. */
export async function GET(req: Request) {
  const denied = await requireUserIfCloud();
  if (denied) return denied;
  const q = new URL(req.url).searchParams.get("q")?.slice(0, 300) ?? "";
  try {
    const channel = await getChannel(q);
    return Response.json({ channel }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof YouTubeError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "No se pudo consultar YouTube." }, { status: 502 });
  }
}
