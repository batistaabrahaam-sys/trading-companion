import { after } from "next/server";
import { discordEnv } from "@/lib/discord";
import { handle, verify } from "../../../../discord/bot.mjs";

export const dynamic = "force-dynamic";

/** Interactions Endpoint URL of the Discord application: commands, buttons and forms. */
export async function POST(req: Request) {
  const d = discordEnv();
  if (!d) return new Response("Discord is not configured", { status: 503 });
  const body = await req.text();
  if (!(await verify(req, body, d.publicKey))) return new Response("invalid request signature", { status: 401 });
  return handle(JSON.parse(body), d.env, { waitUntil: (p: Promise<unknown>) => after(() => p) }, d.api);
}
