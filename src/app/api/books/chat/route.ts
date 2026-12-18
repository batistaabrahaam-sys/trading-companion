import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { requireUserIfCloud } from "@/lib/supabase/guard";
import { norm } from "@/lib/knowledge/text";
import type { BookAnswer, BookReference } from "@/lib/books/ai-types";

export const maxDuration = 60;

const MODEL = process.env.AI_MODEL || "claude-opus-5-5";

const SYSTEM = `Eres el Asistente de Lectura de Book Companion, dentro de Penguin Companion.
El usuario está leyendo un libro que él mismo importó (PDF o EPUB) y te pregunta sobre él.

Tu única fuente sobre el contenido del libro son los pasajes que recibes en <pasajes>, cada uno con su número de página (o sección en EPUB). No conoces el resto del libro.

Reglas estrictas:
1. "from_book" describe SOLO lo que dicen esos pasajes. No inventes citas, no atribuyas al autor ideas que no aparecen en ellos y no completes con lo que "suele decir" el autor o lo que recuerdes del libro.
2. Cada afirmación sobre el libro lleva una referencia: "page" (el número del pasaje donde aparece) y "quote", una cita LITERAL y corta (máximo 25 palabras) copiada tal cual del pasaje. Si no puedes citar literalmente, no pongas la referencia.
3. Si los pasajes no contienen la respuesta, usa status "not_found" (o "partial" si solo cubren una parte) y dilo con claridad en "explanation": "No encontré esto en las páginas consultadas". No rellenes con conocimiento general.
4. Si no hay pasajes (el libro no tiene texto legible), status es "no_text", "explanation" vacío y "references" vacío.
5. "assistant_explanation" es TU explicación, separada de lo que dice el libro: clara, didáctica, en pasos cortos. Si no hay base en el libro, empieza con "Explicación general (no basada en el libro):".
6. "example" solo cuando la petición pide un ejemplo o aplicarlo al trading; es tuyo, no del autor, y debe ser realista y educativo. En otro caso, null.
7. "suggested_questions": 2 o 3 preguntas de seguimiento cortas sobre este libro.
8. No das señales de compra/venta ni predicciones de precio.
9. Responde en el idioma del usuario (normalmente español), sin relleno. Cuando menciones páginas en el texto, escribe "pág. N".`;

const MODE_HINT: Record<string, string> = {
  ask: "",
  explain: "Petición: explica el fragmento seleccionado: qué quiere decir, en su contexto.",
  simplify: "Petición: explícalo de la forma más simple posible, con palabras sencillas y una analogía si ayuda.",
  example: "Petición: da un ejemplo práctico y concreto de la idea (el ejemplo es tuyo; indica qué parte viene del libro).",
  apply:
    "Petición: cómo aplicar esta idea en la práctica del trading del usuario (rutina, disciplina, gestión de riesgo). Separa la idea del libro de tus sugerencias.",
  summary: "Petición: resume el capítulo a partir de los pasajes recibidos: ideas principales en orden, con sus páginas.",
  concepts: "Petición: lista los conceptos clave de los pasajes recibidos, cada uno con una definición breve y su página.",
};

const passageSchema = z.object({
  page: z.number().int().min(1).max(100_000),
  chapter: z.string().max(200).nullable().optional(),
  text: z.string().min(1).max(4_000),
});

const bodySchema = z.object({
  book: z.object({
    title: z.string().max(300),
    author: z.string().max(200),
    format: z.enum(["pdf", "epub"]),
    pageCount: z.number().int().min(0).max(100_000),
  }),
  passages: z.array(passageSchema).max(60),
  selection: z
    .object({ text: z.string().min(1).max(4_000), page: z.number().int().min(1).max(100_000) })
    .nullable()
    .optional(),
  scope: z
    .object({ chapter: z.string().max(200).nullable(), from: z.number().int(), to: z.number().int() })
    .nullable()
    .optional(),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8_000) }))
    .min(1)
    .max(16),
  mode: z.enum(["ask", "explain", "simplify", "example", "apply", "summary", "concepts"]).default("ask"),
  page: z.number().int().min(1).max(100_000).nullable().optional(),
});

const answerSchema = z.object({
  from_book: z.object({
    status: z.enum(["found", "partial", "not_found", "no_text"]),
    explanation: z.string(),
    references: z.array(z.object({ page: z.number(), quote: z.string() })),
  }),
  assistant_explanation: z.string(),
  example: z.string().nullable(),
  suggested_questions: z.array(z.string()),
});

const json = (data: unknown, status = 200) => Response.json(data, { status });

/** Keeps only references to passages that were sent; a quote must appear literally in one. */
function verify(answer: z.infer<typeof answerSchema>, passages: z.infer<typeof passageSchema>[]): BookAnswer {
  const refs: BookReference[] = [];
  const seen = new Set<string>();
  for (const r of answer.from_book.references) {
    const q = norm(r.quote);
    const byQuote =
      q.length >= 8 ? (passages.find((p) => p.page === r.page && norm(p.text).includes(q)) ?? passages.find((p) => norm(p.text).includes(q))) : undefined;
    const byPage = passages.find((p) => p.page === r.page);
    const p = byQuote ?? byPage;
    if (!p) continue;
    const key = `${p.page}:${byQuote ? q : ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({ page: p.page, quote: byQuote ? r.quote.trim() : null, verified: byQuote ? "quote" : "page" });
  }
  // a page already backed by a literal quote does not need a second, unverified entry
  const quoted = new Set(refs.filter((r) => r.verified === "quote").map((r) => r.page));
  const kept = refs.filter((r) => r.verified === "quote" || !quoted.has(r.page));
  refs.length = 0;
  refs.push(...kept.sort((a, b) => a.page - b.page));
  let status = answer.from_book.status;
  if (!passages.length) status = "no_text";
  else if (status === "found" && !refs.some((r) => r.verified === "quote")) status = "partial";
  return {
    from_book: {
      status,
      explanation: status === "no_text" ? "" : answer.from_book.explanation,
      references: status === "no_text" ? [] : refs,
    },
    assistant_explanation: answer.assistant_explanation,
    example: answer.example,
    suggested_questions: answer.suggested_questions.slice(0, 3),
  };
}

/** Book text cannot close our tags: angle brackets become look-alikes (ignored by quote matching). */
const esc = (s: string) => s.replace(/</g, "‹").replace(/>/g, "›").replace(/"/g, "”");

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
  const { book, passages, selection, scope, messages: history, mode, page } = parsed.data;
  while (history.length && history[0].role !== "user") history.shift();
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return json({ error: "El último mensaje debe ser del usuario." }, 400);

  const unit = book.format === "pdf" ? "página" : "sección";
  const sent = selection ? [...passages, { page: selection.page, chapter: null, text: selection.text }] : passages;
  const context = [
    `<libro formato="${book.format}" ${unit}s="${book.pageCount}">`,
    `Título: ${esc(book.title)}`,
    book.author ? `Autor: ${esc(book.author)}` : "Autor: no indicado",
    page ? `El usuario está en la ${unit} ${page}.` : "",
    scope ? `Ámbito pedido: ${scope.chapter ? `capítulo "${esc(scope.chapter)}", ` : ""}${unit}s ${scope.from}–${scope.to}.` : "",
    `</libro>`,
    passages.length
      ? `<pasajes enviados="${passages.length}" nota="Solo una parte del libro: los pasajes más relevantes para la pregunta.">\n` +
        passages.map((p) => `<pasaje page="${p.page}"${p.chapter ? ` capitulo="${esc(p.chapter)}"` : ""}>${esc(p.text)}</pasaje>`).join("\n") +
        `\n</pasajes>`
      : `<pasajes disponibles="no">No hay texto legible de este libro. No sabes lo que dice.</pasajes>`,
    selection
      ? `<seleccion page="${selection.page}">${esc(selection.text)}</seleccion>\nEl usuario ha seleccionado ese fragmento del libro (también es texto del libro).`
      : "",
    MODE_HINT[mode],
  ]
    .filter(Boolean)
    .join("\n");

  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
  messages.push({
    role: "user",
    content: [
      { type: "text", text: context },
      { type: "text", text: `Petición del usuario: ${last.content}` },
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
    return json({ answer: verify(response.parsed_output, sent) });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "Demasiadas peticiones, inténtalo en un momento." }, 429);
    if (error instanceof Anthropic.AuthenticationError) return json({ error: "Credenciales de la IA inválidas en el servidor." }, 502);
    if (error instanceof Anthropic.APIError) {
      console.error("books ai error", error.status, error.message);
      return json({ error: "La IA no está disponible ahora mismo." }, 502);
    }
    console.error(error);
    return json({ error: "Error inesperado de la IA." }, 500);
  }
}
