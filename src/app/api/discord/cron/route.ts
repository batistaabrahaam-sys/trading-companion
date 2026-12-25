import { discordEnv } from "@/lib/discord";
import { CURRENT_UPDATE, UPDATES } from "@/lib/updates";
import { postRelease, scheduled } from "../../../../../discord/bot.mjs";

export const dynamic = "force-dynamic";

/** Called by the scheduled job in worker.mjs, which proves itself with the bot token. */
export async function POST(req: Request) {
  const d = discordEnv();
  if (!d || req.headers.get("authorization") !== `Bot ${d.token}`) return new Response("not found", { status: 404 });
  const at = new Date(Number(req.headers.get("x-time")) || Date.now());
  const items = UPDATES.filter((u) => u.release === CURRENT_UPDATE);
  const [release, daily] = await Promise.allSettled([postRelease(CURRENT_UPDATE, items, d.env, d.api), scheduled(at, d.env, d.api)]);
  const show = (r: PromiseSettledResult<unknown>) => (r.status === "fulfilled" ? r.value : String(r.reason));
  return Response.json({ release: show(release), daily: show(daily) });
}
