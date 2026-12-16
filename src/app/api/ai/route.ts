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

/** Extra guidance when the request comes from the Chrome extension inside TradingView. */
const EXTENSION_SYSTEM = `Contexto adicional: el usuario te habla desde el asistente flotante de Trading Companion dentro de TradingView.
- Puede adjuntar capturas del gráfico. Descríbelas con objetividad: instrumento y temporalidad si se ven, estructura (máximos/mínimos, tendencia visible), zonas y niveles marcados, indicadores y dibujos presentes. Si algo no se lee bien, dilo.
- Relaciona lo que ves con las reglas, el plan y las sesiones del usuario (consúltalos con get_rules, get_sessions, get_day_summary) y pregunta qué dice su plan antes de opinar.
- Explica conceptos de forma educativa. No des señales de compra/venta, entradas, objetivos de precio ni predicciones: ese criterio corresponde al plan del usuario.
- Desde la extensión sólo puedes consultar datos; si el usuario quiere crear notas o tareas, indícale que lo haga en la app.
- Respuestas breves: caben en una ventana pequeña.`;

const READ_TOOLS = new Set(["get_tasks", "get_rules", "get_notes", "get_sessions", "get_day_summary"]);
const MAX_IMAGE_B64 = 2_000_000; // ~1.5 MB per image

const imageSchema = z.object({
  media_type: z.enum(["image/png", "image/jpeg", "image/webp"]),
  data: z.string().min(16).max(MAX_IMAGE_B64).regex(/^[A-Za-z0-9+/=]+$/),
});

const bodySchema = z.object({
  /** "extension": read-only tools + TradingView guidance. Defaults to the web app. */
  client: z.enum(["web", "extension"]).optional(),
  /** screenshots attached by the user to the last message (extension) */
  images: z.array(imageSchema).max(2).optional(),
  /** when the extension copied the snapshot from the app (ISO) */
  snapshotSyncedAt: z.string().max(40).nullable().optional(),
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

/** Status for clients (extension connection indicator). Exposes no secrets. */
export async function GET() {
  const configured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
  let signedIn: boolean | null = null;
  if (isSupabaseConfigured) {
    const sb = await getServerSupabase();
    const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
    signedIn = Boolean(data.user);
  }
  return Response.json({ configured, authRequired: isSupabaseConfigured, signedIn }, { headers: { "cache-control": "no-store" } });
}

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
  if (raw.length > 4_500_000) return json({ error: "Petición demasiado grande." }, 413);
  let body: unknown;
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    return json({ error: "Petición inválida." }, 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return json({ error: "Petición inválida." }, 400);
  const { messages: history, images = [], client: origin = "web", snapshotSyncedAt } = parsed.data;
  // only screenshots may make a request large
  if (raw.length - images.reduce((n, i) => n + i.data.length, 0) > 400_000) return json({ error: "Petición demasiado grande." }, 413);
  const fromExtension = origin === "extension";
  const tools = fromExtension ? TOOLS.filter((t) => READ_TOOLS.has(t.name)) : TOOLS;
  const snapshot = parsed.data.snapshot as AISnapshot;

  // history must start with a user turn
  while (history.length && history[0].role !== "user") history.shift();
  const last = history[history.length - 1];
  if (!last || last.role !== "user") return json({ error: "El último mensaje debe ser del usuario." }, 400);

  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(0, -1).map((m) => ({ role: m.role, content: m.content }));
  const context =
    `[Contexto] Hoy es ${snapshot.today} (${snapshot.timezone}). Hora actual: ${snapshot.now}.` +
    (fromExtension
      ? snapshotSyncedAt
        ? ` Datos del usuario copiados de la app: ${snapshotSyncedAt}.`
        : " Los datos del usuario no están disponibles todavía (no ha abierto la app con la extensión instalada)."
      : "");
  messages.push({
    role: "user",
    content: [
      { type: "text", text: context },
      ...images.map((img) => ({ type: "image" as const, source: { type: "base64" as const, media_type: img.media_type, data: img.data } })),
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
        system: [
          { type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } },
          ...(fromExtension ? [{ type: "text" as const, text: EXTENSION_SYSTEM }] : []),
        ],
        tools,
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
          const r = READ_TOOLS.has(b.name) || !fromExtension ? runTool(b.name, b.input, snapshot, actions) : { content: "No disponible desde la extensión.", isError: true };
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
