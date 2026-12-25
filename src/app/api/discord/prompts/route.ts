import { discordEnv } from "@/lib/discord";
import { getServerSupabase } from "@/lib/supabase/server";
import { listPrompts } from "../../../../../discord/bot.mjs";

export const dynamic = "force-dynamic";

/** The team's Discord forum. Only for accounts in public.app_team. */
export async function GET() {
  const headers = { "cache-control": "no-store" };
  const sb = await getServerSupabase();
  const { data: auth } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  if (!sb || !auth.user) return Response.json({ error: "Inicia sesión para continuar." }, { status: 401, headers });
  const { data: team } = await sb.from("app_team").select("user_id").maybeSingle();
  if (!team) return Response.json({ error: "Esta sección es solo para el equipo." }, { status: 403, headers });
  const d = discordEnv();
  if (!d) return Response.json({ configured: false, prompts: [] }, { headers });
  try {
    return Response.json({ configured: true, prompts: await listPrompts(d.env, d.api) }, { headers });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Discord no respondió. Inténtalo de nuevo." }, { status: 502, headers });
  }
}
