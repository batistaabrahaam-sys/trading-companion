import { getUploadsPage, getVideos, YouTubeError } from "@/lib/knowledge/youtube";
import { requireUserIfCloud } from "@/lib/supabase/guard";

const PLAYLIST = /^[A-Za-z0-9_-]{10,64}$/;
const VIDEO = /^[A-Za-z0-9_-]{11}$/;

/**
 * GET /api/knowledge/videos?playlist=UU…&pageToken=…  — one page (50) of a channel's uploads.
 * GET /api/knowledge/videos?ids=a,b,c                 — details for specific videos.
 * The client walks every page, so there is no limit on the library size.
 */
export async function GET(req: Request) {
  const denied = await requireUserIfCloud();
  if (denied) return denied;
  const sp = new URL(req.url).searchParams;
  try {
    const ids = sp.get("ids");
    if (ids) {
      const list = ids.split(",").filter((x) => VIDEO.test(x)).slice(0, 50);
      if (!list.length) return Response.json({ error: "IDs de vídeo inválidos." }, { status: 400 });
      return Response.json({ videos: await getVideos(list) }, { headers: { "cache-control": "private, max-age=300" } });
    }
    const playlist = sp.get("playlist") ?? "";
    const token = sp.get("pageToken");
    if (!PLAYLIST.test(playlist) || (token && !/^[A-Za-z0-9_-]{1,200}$/.test(token))) {
      return Response.json({ error: "Parámetros inválidos." }, { status: 400 });
    }
    const page = await getUploadsPage(playlist, token);
    return Response.json(page, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    if (e instanceof YouTubeError) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "No se pudo consultar YouTube." }, { status: 502 });
  }
}
