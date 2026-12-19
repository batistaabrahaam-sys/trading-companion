import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSupabase } from "@/lib/supabase/server";
import {
  livekitConfig,
  participantToken,
  TOKEN_TTL,
} from "@/lib/social/livekit";

export const dynamic = "force-dynamic";

const body = z.object({ room: z.string().uuid() });
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "cache-control": "no-store" } });

/**
 * LiveKit access token for the signed-in user. The database decides (with the user's own session)
 * whether they are an active participant and whether they may speak.
 */
export async function POST(req: Request) {
  const cfg = livekitConfig();
  if (!cfg) return json({ error: "social:live_not_configured" }, 503);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "social:bad_request" }, 400);
  const sb = await getServerSupabase();
  if (!sb) return json({ error: "social:live_not_configured" }, 503);
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return json({ error: "social:auth_required" }, 401);
  const { data, error } = await sb.rpc("social_live_token_grant", {
    p_room: parsed.data.room,
  });
  if (error || !data) {
    const code =
      /social:[a-z_]+/.exec(error?.message ?? "")?.[0] ?? "social:forbidden";
    return json({ error: code }, 403);
  }
  const g = data as {
    identity: string;
    name: string;
    role: string;
    can_publish: boolean;
    hidden: boolean;
  };
  const token = await participantToken(cfg, {
    room: parsed.data.room,
    identity: g.identity,
    name: g.name,
    canPublish: g.can_publish,
    hidden: g.hidden,
  });
  return json({
    token,
    url: cfg.url,
    role: g.role,
    canPublish: g.can_publish,
    expiresIn: TOKEN_TTL,
  });
}
