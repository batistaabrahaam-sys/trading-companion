import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const body = z.object({ room: z.string().uuid() });
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });

/**
 * Leaves a live room with the user's own session. The app calls it with `keepalive` when the page
 * is closed or left, so other people stop seeing someone who is no longer there.
 */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "social:bad_request" }, 400);
  const sb = await getServerSupabase();
  if (!sb) return json({ error: "social:live_not_configured" }, 503);
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return json({ error: "social:auth_required" }, 401);
  const { error } = await sb.rpc("social_live_leave", {
    p_room: parsed.data.room,
  });
  if (error) {
    const code =
      /social:[a-z_]+/.exec(error.message)?.[0] ?? "social:forbidden";
    return json({ error: code }, 403);
  }
  return json({ ok: true });
}
