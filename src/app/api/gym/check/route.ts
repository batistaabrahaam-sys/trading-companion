import { checkPlace } from "@/lib/gym/place-check";
import { getServerSupabase } from "@/lib/supabase/server";

const MAX_BYTES = 400_000;
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });

/**
 * The photo that confirms a workout. It is read from the request, checked and forgotten: it is not written anywhere.
 * { ok, reason, left }; `unchecked` when the service could not look at it, which is not the person's fault.
 */
export async function POST(req: Request) {
  const sb = await getServerSupabase();
  const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  if (!sb || !data.user) return json({ error: "auth" }, 401);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return json({ error: "photo" }, 413);
  const photo = await req.arrayBuffer();
  const head = new Uint8Array(photo.slice(0, 3));
  if (photo.byteLength < 1000 || photo.byteLength > MAX_BYTES || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return json({ error: "photo" }, 400);
  const taken = await sb.rpc("app_gym_check_take");
  if (taken.error) return json({ error: "busy" }, 503);
  const left = taken.data as number;
  if (left < 0) return json({ error: "limit" }, 429);
  const found = await checkPlace(photo);
  return json(found ? { ...found, left } : { ok: true, reason: null, unchecked: true, left });
}
