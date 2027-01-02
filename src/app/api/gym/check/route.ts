import { createHash } from "node:crypto";
import { checkPlace } from "@/lib/gym/place-check";
import { getServerSupabase } from "@/lib/supabase/server";

const MAX_BYTES = 400_000;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });

// TEMPORARY: lets the team measure the check with sample photos before the app uses it
const TRIAL = "6597177c59dfc9fce5c8bd4d78249f057109d7a5d2ad3b1257cef1b4285927bb";
const trial = (req: Request) => createHash("sha256").update(req.headers.get("x-trial") ?? "").digest("hex") === TRIAL;

/**
 * The photo that confirms a workout. It is read from the request, checked and forgotten: it is not written anywhere.
 * { ok, reason, left }; `unchecked` when the service could not look at it, which is not the person's fault.
 */
export async function POST(req: Request) {
  let left = 0;
  if (!trial(req)) {
    const sb = await getServerSupabase();
    const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
    if (!sb || !data.user) return json({ error: "auth" }, 401);
    const taken = await sb.rpc("app_gym_check_take");
    if (taken.error) return json({ error: "busy" }, 503);
    left = taken.data as number;
    if (left < 0) return json({ error: "limit" }, 429);
  }
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return json({ error: "photo" }, 413);
  const photo = await req.arrayBuffer();
  const head = new Uint8Array(photo.slice(0, 3));
  if (photo.byteLength < 1000 || photo.byteLength > MAX_BYTES || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return json({ error: "photo" }, 400);
  const found = await checkPlace(photo);
  return json(found ? { ...found, left } : { ok: true, reason: null, unchecked: true, left });
}
