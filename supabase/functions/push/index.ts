/** Sends the notices that are due. Called every minute by pg_cron (migration 0021) with a key only the database knows. */
import { createKeys, encrypt, vapid } from "./webpush.ts";

interface Item {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  title: string;
  body: string;
  url: string;
  tag: string;
}

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function rpc(name: string, args: unknown) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: SERVICE, authorization: `Bearer ${SERVICE}`, "content-type": "application/json" }, body: JSON.stringify(args) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

async function send(i: Item, publicKey: string, jwk: JsonWebKey): Promise<number> {
  const { title, body, url, tag } = i;
  const payload = await encrypt(JSON.stringify({ title, body, url, tag }), i.p256dh, i.auth);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(i.endpoint, {
      method: "POST",
      headers: { authorization: await vapid(i.endpoint, publicKey, jwk), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "3600", urgency: "high" },
      body: payload,
      signal: AbortSignal.timeout(6000),
    });
    await res.body?.cancel();
    if (res.status < 500 || attempt) return res.status;
    await new Promise((r) => setTimeout(r, 800));
  }
}

Deno.serve(async (req) => {
  const key = req.headers.get("x-push-key");
  if (!key) return new Response("not found", { status: 404 });
  try {
    let c = await rpc("push_claim", { p_key: key });
    if (c.setup) {
      const k = await createKeys();
      await rpc("push_setup", { p_key: key, p_public: k.publicKey, p_private: k.privateJwk });
      c = await rpc("push_claim", { p_key: key });
    }
    const items = c.items as Item[];
    const results = await Promise.allSettled(items.map((i) => send(i, c.public_key, c.private_jwk)));
    const gone = [...new Set(items.filter((_, n) => { const r = results[n]; return r.status === "fulfilled" && (r.value === 404 || r.value === 410); }).map((i) => i.id))];
    if (gone.length) await rpc("push_drop", { p_key: key, p_ids: gone });
    const statuses = results.map((r) => (r.status === "fulfilled" ? r.value : "error"));
    if (items.length) console.log("push", JSON.stringify({ sent: items.length, statuses, gone: gone.length }));
    return Response.json({ sent: items.length, statuses });
  } catch (e) {
    console.error(String(e));
    return new Response(String(e).includes("push:forbidden") ? "not found" : "error", { status: String(e).includes("push:forbidden") ? 404 : 500 });
  }
});
