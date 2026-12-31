import { createHash } from "node:crypto";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { listen, understand, type WorkersAI } from "@/lib/voice/understand";

/** Temporary: checks the models with test voices before the button is shown. Removed in the next release. */
export async function POST(req: Request) {
  const key = createHash("sha256").update(req.headers.get("x-check") ?? "").digest("hex");
  if (key !== "686a74507aab01b81bcfce0d9198263d2ba57c7b7ab6e95421e79e83858f5b31") return new Response(null, { status: 404 });
  const log: unknown[] = [];
  const t = Date.now();
  try {
    const real = (getCloudflareContext().env as { AI?: WorkersAI }).AI;
    if (!real) return Response.json({ error: "no binding" });
    const ai: WorkersAI = {
      run: async (m, i) => {
        const out = await real.run(m, i);
        log.push({ m, ms: Date.now() - t, out: JSON.stringify(out).slice(0, 1200) });
        return out;
      },
    };
    const q = new URL(req.url).searchParams;
    const text = q.get("text") ?? (await listen(ai, await req.arrayBuffer()));
    return Response.json({ text, actions: await understand(ai, text, q.get("today")!, q.get("now")!), log });
  } catch (e) {
    return Response.json({ error: String(e), log });
  }
}
