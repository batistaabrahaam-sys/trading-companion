import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { requireUserIfCloud } from "@/lib/supabase/guard";
import { norm } from "@/lib/knowledge/text";
import { fmtTime } from "@/lib/knowledge/time";
import type { VideoAnswer } from "@/lib/knowledge/types";

export const maxDuration = 60;

const MODEL = process.env.AI_MODEL || "claude-opus-5-5";

const SYSTEM = `Eres AI Video Companion, el tutor de la biblioteca ICT Knowledge Engine de Trading Companion.
El usuario está estudiando un vídeo concreto de un creador de YouTube y te pregunta sobre él.

Fuente principal: los fragmentos de la transcripción del vídeo que recibes en <transcripcion>, cada uno con su marca de tiempo.

Reglas estrictas:
1. Lo que explica el creador ("from_video") se basa EXCLUSIVAMENTE en esos fragmentos. No inventes frases del creador ni le atribuyas opiniones que no aparecen en ellos.
2. Cada afirmación sobre lo que dice el creador lleva una referencia: "start_sec" (segundos, tomados de la marca del fragmento donde aparece) y "quote", una cita LITERAL y corta (máximo 20 palabras) copiada tal cual del fragmento.
3. Si los fragmentos no contienen información suficiente para responder, usa status "not_found" (o "partial" si solo cubren una parte) y dilo con claridad en "explanation". No rellenes con conocimiento general.
4. Si no hay transcripción, status es "no_transcript", "explanation" queda vacío y "references" vacío.
5. "simple_explanation" es TU explicación didáctica, sencilla y en pasos, apoyada en lo que dijo el creador. Si no hay base en el vídeo, explica el concepto en general y empieza con "Explicación general (no basada en el vídeo):".
6. "additional_info" solo si el usuario pide más información, otro ejemplo, comparaciones o contexto general de ICT; es conocimiento externo al vídeo y debe presentarse así. En otro caso, null.
7. "suggested_questions": 2 o 3 preguntas de seguimiento útiles y cortas sobre este vídeo.
8. No das señales de compra/venta ni predicciones de precio: es material educativo.
9. Responde en el idioma del usuario (normalmente español), claro y sin relleno. Usa las marcas de tiempo en formato mm:ss cuando las menciones en el texto.`;

const MODE_HINT: Record<string, string> = {
  ask: "",
  simple: "Petición: explícalo de la forma más sencilla posible, con pasos cortos y una analogía si ayuda.",
  deeper: "Petición: profundiza en el concepto: matices, condiciones, errores comunes y cómo se relaciona con otros conceptos que aparezcan en los fragmentos.",
  summary: "Petición: resume lo que explica el creador en los fragmentos recibidos (puntos clave en orden, con sus marcas de tiempo).",
};

const chunkSchema = z.object({ start: z.number().min(0).max(86_400), end: z.number().min(0).max(86_400), text: z.string().min(1).max(4_000) });

const bodySchema = z.object({
  video: z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
    title: z.string().max(300),
    channelTitle: z.string().max(200),
    publishedAt: z.string().max(40).nullable().optional(),
    durationSec: z.number().min(0).max(864_000).nullable().optional(),
  }),
  transcript: z
    .object({
      source: z.string().max(40),
      language: z.string().max(20).nullable().optional(),
      strategy: z.string().max(20),
      totalChunks: z.number().int().min(0).max(100_000),
      chunks: z.array(chunkSchema).max(80),
    })
    .nullable(),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8_000) }))
    .min(1)
    .max(16),
  mode: z.enum(["ask", "simple", "deeper", "summary"]).default("ask"),
  atSec: z.number().min(0).max(864_000).nullable().optional(),
  wantsExtra: z.boolean().optional(),
});

const answerSchema = z.object({
  from_video: z.object({
    status: z.enum(["found", "partial", "not_found", "no_transcript"]),
    explanation: z.string(),
    references: z.array(z.object({ start_sec: z.number(), quote: z.string() })),
  }),
  simple_explanation: z.string(),
  additional_info: z.string().nullable(),
  suggested_questions: z.array(z.string()),
});


const json = (data: unknown, status = 200) => Response.json(data, { status });

/** Keeps only references that point inside a fragment we actually sent; checks quotes literally. */
function verify(answer: z.infer<typeof answerSchema>, chunks: z.infer<typeof chunkSchema>[]): VideoAnswer {
  const refs: VideoAnswer["from_video"]["references"] = [];
  const seen = new Set<number>();
  for (const r of answer.from_video.references) {
    const q = norm(r.quote);
    // quote found in a sent fragment: trust that fragment's time
    const byQuote = q.length >= 8 ? chunks.find((c) => norm(c.text).includes(q)) : undefined;
    const byTime = chunks.find((c) => r.start_sec >= c.start - 2 && r.start_sec <= c.end + 2);
    const c = byQuote ?? byTime;
    if (!c) continue;
    const start = byQuote && !(r.start_sec >= c.start - 2 && r.start_sec <= c.end + 2) ? c.start : r.start_sec;
    const key = Math.round(start);
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({ start_sec: Math.max(0, Math.floor(start)), quote: byQuote ? r.quote.trim() : null, verified: byQuote ? "quote" : "time" });
  }
  refs.sort((a, b) => a.start_sec - b.start_sec);
  let status = answer.from_video.status;
  if (!chunks.length) status = "no_transcript";
  else if (status === "found" && !refs.length) status = "partial";
  return {
    ...answer,
    from_video: {
      status,
      explanation: status === "no_transcript" ? "" : answer.from_video.explanation,
      references: status === "no_transcript" ? [] : refs,
    },
    suggested_questions: answer.suggested_questions.slice(0, 3),
  };
}

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return json({ error: "La IA no está configurada: falta ANTHROPIC_API_KEY en el servidor." }, 503);
  }
  const denied = await requireUserIfCloud();
  if (denied) return denied;

  const raw = await req.text();
  if (raw.length > 400_000) return json({ error: "Petición demasiado grande." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    return json({ error: "Petición inválida." }, 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json({ error: "Petición inválida." }, 400);
  const { video, transcript, messages: history, mode, atSec, wantsExtra } = parsed.data;
  while (history.length && history[0].role !== "user") history.shift();
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return json({ error: "El último mensaje debe ser del usuario." }, 400);

  const chunks = transcript?.chunks ?? [];
  const context = [
    `<video id="${video.id}">`,
    `Título original: ${video.title}`,
    `Creador: ${video.channelTitle}`,
    video.durationSec ? `Duración: ${fmtTime(video.durationSec)}` : "",
    atSec != null ? `El usuario está ahora en el minuto ${fmtTime(atSec)} del vídeo.` : "",
    `</video>`,
    chunks.length
      ? `<transcripcion fuente="${transcript!.source}" fragmentos_enviados="${chunks.length}" fragmentos_totales="${transcript!.totalChunks}" seleccion="${transcript!.strategy}">\n` +
        chunks.map((c) => `<fragmento inicio="${fmtTime(c.start)}" start_sec="${Math.floor(c.start)}" fin="${fmtTime(c.end)}">${c.text}</fragmento>`).join("\n") +
        `\n</transcripcion>`
      : `<transcripcion disponible="no">Este vídeo no tiene transcripción importada. No sabes lo que dice el creador.</transcripcion>`,
    MODE_HINT[mode],
    wantsExtra ? "El usuario ha pedido también información adicional fuera del vídeo." : "",
  ]
    .filter(Boolean)
    .join("\n");

  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
  messages.push({
    role: "user",
    content: [
      { type: "text", text: context },
      { type: "text", text: `Pregunta del usuario: ${last.content}` },
    ],
  });

  const client = new Anthropic();
  try {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(answerSchema) },
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages,
    });
    if (response.stop_reason === "refusal") return json({ error: "La IA no puede responder a esa petición." }, 422);
    if (!response.parsed_output) return json({ error: "La IA devolvió una respuesta incompleta. Inténtalo de nuevo." }, 502);
    const answer = verify(response.parsed_output, chunks);
    return json({ answer });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "Demasiadas peticiones, inténtalo en un momento." }, 429);
    if (error instanceof Anthropic.AuthenticationError) return json({ error: "Credenciales de la IA inválidas en el servidor." }, 502);
    if (error instanceof Anthropic.APIError) {
      console.error("knowledge ai error", error.status, error.message);
      return json({ error: "La IA no está disponible ahora mismo." }, 502);
    }
    console.error(error);
    return json({ error: "Error inesperado de la IA." }, 500);
  }
}
