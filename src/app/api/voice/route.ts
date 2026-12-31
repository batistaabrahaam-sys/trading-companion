import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getServerSupabase } from "@/lib/supabase/server";
import { VOICE_MAX, type VoiceResponse } from "@/lib/voice/actions";
import { listen, understand, type WorkersAI } from "@/lib/voice/understand";

const MAX_BYTES = 1_100_000; // 30 s of WAV at 16 kHz are 960 kB
const fail = (error: string, status: number) => Response.json({ error }, { status });

/**
 * One spoken order: the audio is written down, turned into actions and forgotten. Nothing is stored here, and the
 * app is the one that carries the actions out.
 */
export async function POST(req: Request) {
  const sb = isSupabaseConfigured ? await getServerSupabase() : null;
  const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  if (!sb || !data.user) return fail("Inicia sesión para usar el asistente de voz.", 401);

  let ai: WorkersAI | undefined;
  try {
    ai = (getCloudflareContext().env as { AI?: WorkersAI }).AI;
  } catch {}
  if (!ai) return fail("El asistente de voz no está disponible ahora.", 503);

  const q = new URL(req.url).searchParams;
  const today = q.get("today") ?? "";
  const now = q.get("now") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || Number.isNaN(Date.parse(today)) || !/^\d{2}:\d{2}$/.test(now)) return fail("Petición inválida.", 400);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) return fail("La orden es demasiado larga.", 413);
  const audio = await req.arrayBuffer();
  if (audio.byteLength > MAX_BYTES) return fail("La orden es demasiado larga.", 413);
  if (audio.byteLength < 2000) return fail("No se escuchó nada. Inténtalo otra vez.", 400);

  // the size of a WAV says how long it is; anything else counts as the longest
  const wav = new TextDecoder().decode(audio.slice(0, 4)) === "RIFF";
  const { data: left, error } = await sb.rpc("app_voice_use", { p_seconds: wav ? Math.ceil(audio.byteLength / 32_000) : VOICE_MAX });
  if (error) {
    if (error.message.includes("voice:limit")) return fail("Llegaste al límite de órdenes de hoy. Mañana tienes más.", 429);
    if (error.message.includes("voice:full")) return fail("El asistente descansa hasta mañana: hoy ya se usó toda la cuota gratis.", 429);
    return fail("El asistente de voz no está disponible ahora.", 503);
  }

  try {
    const text = await listen(ai, audio);
    if (!text) return fail("No se escuchó nada. Inténtalo otra vez.", 422);
    return Response.json({ text, actions: await understand(ai, text, today, now), left: Number(left) } satisfies VoiceResponse, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("voice", (e as Error)?.message);
    return fail("No pude entender la orden. Inténtalo otra vez.", 502);
  }
}
