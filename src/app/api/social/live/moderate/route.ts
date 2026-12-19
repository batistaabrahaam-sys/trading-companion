import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import {
  deleteRoom,
  livekitConfig,
  removeParticipant,
  setCanPublish,
} from "@/lib/social/livekit";

export const dynamic = "force-dynamic";

const body = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("role"),
    room: z.string().uuid(),
    user: z.string().uuid(),
    role: z.enum(["speaker", "listener"]),
  }),
  z.object({
    action: z.literal("remove"),
    room: z.string().uuid(),
    user: z.string().uuid(),
  }),
  z.object({ action: z.literal("end"), room: z.string().uuid() }),
]);
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });

/**
 * Host actions. The database applies them first with the caller's session (so only the host or staff
 * can), then LiveKit is told, so a removed person is disconnected and a listener cannot keep speaking.
 */
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "social:bad_request" }, 400);
  const sb = await getServerSupabase();
  if (!sb) return json({ error: "social:live_not_configured" }, 503);
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return json({ error: "social:auth_required" }, 401);
  const b = parsed.data;
  const { error } =
    b.action === "role"
      ? await sb.rpc("social_live_set_role", {
          p_room: b.room,
          p_user: b.user,
          p_role: b.role,
        })
      : b.action === "remove"
        ? await sb.rpc("social_live_remove", { p_room: b.room, p_user: b.user })
        : await sb.rpc("social_live_end", { p_room: b.room });
  if (error) {
    const code =
      /social:[a-z_]+/.exec(error.message)?.[0] ?? "social:forbidden";
    return json({ error: code }, 403);
  }
  const cfg = livekitConfig();
  if (!cfg) return json({ ok: true, livekit: "not_configured" });
  try {
    if (b.action === "role")
      await setCanPublish(cfg, b.room, b.user, b.role === "speaker");
    else if (b.action === "remove")
      await removeParticipant(cfg, b.room, b.user);
    else await deleteRoom(cfg, b.room);
    return json({ ok: true, livekit: "ok" });
  } catch {
    // the database change stands; tokens of removed people are refused from now on
    return json({ ok: true, livekit: "error" });
  }
}
