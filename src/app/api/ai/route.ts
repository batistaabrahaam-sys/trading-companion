import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { TOOLS, runTool } from "@/lib/ai/tools";
import type { AIAction, AIResponse, AISnapshot } from "@/lib/ai/types";
import { getServerSupabase } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const maxDuration = 60;

const MODEL = process.env.AI_MODEL || "claude-opus-5-5";
const MAX_STEPS = 6;

const SYSTEM = `Eres Companion, el asistente integrado en Trading Companion: un centro de control personal para traders.
Tu trabajo es ayudar a organizar la rutina del usuario: tareas, reglas, notas, sesiones de mercado, checklists y reflexiones diarias.

Normas:
- Responde siempre en español, breve y concreto (máximo ~120 palabras salvo que pidan un resumen).
- Basa tus respuestas en los datos del usuario: consúltalos con las herramientas get_* antes de afirmar nada sobre ellos. Si no hay datos, dilo y sugiere cómo crearlos.
- Puedes crear notas, tareas, checklists, etiquetar notas y guardar recaps con las herramientas create_*/tag_note/save_recap cuando el usuario lo pida o lo acepte claramente.
- No das señales, predicciones de precio ni recomendaciones de inversión. Si te las piden, recuerda con amabilidad que tu papel es la disciplina y la organización, y remite a las reglas del usuario.
- No inventes tareas, reglas ni cifras.`;

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(8000) }))
    .min(1)
    .max(40),
  snapshot: z.object({
    today: z.string(),
    timezone: z.string(),
    now: z.string(),
    tasks: z.array(z.any()).max(300),
    rules: z.array(z.any()).max(300),
    notes: z.array(z.any()).max(200),
    sessions: z.array(z.any()).max(50),
    goals: z.array(z.any()).max(100),
    recaps: z.array(z.any()).max(30),
  }),
});

const json = (data: unknown, status = 200) => Response.json(data, { status });

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return json({ error: "El asistente no está configurado: falta ANTHROPIC_API_KEY en el servidor." }, 503);
  }
  // With Supabase enabled, only signed-in users may spend the server key.
  if (isSupabaseConfigured) {
    const sb = await getServerSupabase();
    const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
    if (!data.user) return json({ error: "Inicia sesión para usar el asistente." }, 401);
  }

  const raw = await req.text();
  if (raw.length > 400_000) return json({ error: "Petición demasiado grande." }, 413);
  const parsed = bodySchema.safeParse(JSON.parse(raw || "{}"));
  if (!parsed.success) return json({ error: "Petición inválida." }, 400);
  const { messages: history } = parsed.data;
  const snapshot = parsed.data.snapshot as AISnapshot;

  // history must start with a user turn
  while (history.length && history[0].role !== "user") history.shift();
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return json({ error: "El último mensaje debe ser del usuario." }, 400);

  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
  messages.push({
    role: "user",
    content: [
      { type: "text", text: `[Contexto] Hoy es ${snapshot.today} (${snapshot.timezone}). Hora actual: ${snapshot.now}.` },
      { type: "text", text: last.content },
    ],
  });

  const client = new Anthropic();
  const actions: AIAction[] = [];

  try {
    for (let step = 0; step < MAX_STEPS; step++) {
      const response = await client.beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low" },
        system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
        tools: TOOLS,
        messages,
      });

      if (response.stop_reason === "refusal") {
        return json({ reply: "No puedo ayudar con esa petición. Puedo ayudarte con tus tareas, reglas, notas y rutina.", actions } satisfies AIResponse);
      }

      const toolUses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      if (response.stop_reason !== "tool_use" || !toolUses.length) {
        const reply = response.content
          .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
          .map((b) => b.text)
          .join("\n")
          .trim();
        return json({ reply: reply || (actions.length ? "Hecho." : "…"), actions } satisfies AIResponse);
      }

      messages.push({ role: "assistant", content: response.content });
      messages.push({
        role: "user",
        content: toolUses.map((b) => {
          const r = runTool(b.name, b.input, snapshot, actions);
          return { type: "tool_result" as const, tool_use_id: b.id, content: r.content, ...(r.isError ? { is_error: true } : {}) };
        }),
      });
    }
    return json({ reply: "He realizado varias acciones. ¿Necesitas algo más?", actions } satisfies AIResponse);
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) return json({ error: "Demasiadas peticiones, inténtalo en un momento." }, 429);
    if (error instanceof Anthropic.AuthenticationError) return json({ error: "Credenciales del asistente inválidas en el servidor." }, 502);
    if (error instanceof Anthropic.APIError) {
      console.error("AI error", error.status, error.message);
      return json({ error: "El asistente no está disponible ahora mismo." }, 502);
    }
    console.error(error);
    return json({ error: "Error inesperado del asistente." }, 500);
  }
}
