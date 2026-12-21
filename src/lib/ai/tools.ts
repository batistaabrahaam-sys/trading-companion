import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { AIAction, AISnapshot } from "./types";

type Tool = Anthropic.Beta.BetaTool;

const obj = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object" as const,
  properties,
  required,
  additionalProperties: false,
});

export const TOOLS: Tool[] = [
  {
    name: "get_tasks",
    description: "Devuelve las tareas del usuario (pendientes, de hoy y recurrentes) con prioridad, categoría, fecha límite y si están hechas hoy.",
    input_schema: obj({ only_pending: { type: "boolean", description: "true para devolver sólo las no completadas hoy" } }, ["only_pending"]),
    strict: true,
  },
  {
    name: "get_rules",
    description: "Devuelve las reglas de trading guardadas por el usuario. Filtra opcionalmente por categoría o sólo favoritas.",
    input_schema: obj({ favorites_only: { type: "boolean" }, category: { type: ["string", "null"] } }, ["favorites_only", "category"]),
    strict: true,
  },
  {
    name: "get_notes",
    description: "Devuelve las notas rápidas recientes del usuario (id, contenido, etiquetas, fecha). Usa query para filtrar por texto.",
    input_schema: obj({ query: { type: ["string", "null"] } }, ["query"]),
    strict: true,
  },
  {
    name: "get_sessions",
    description: "Devuelve las sesiones de mercado configuradas (id, zona horaria, horario, días 0=domingo, checklist).",
    input_schema: obj({}),
    strict: true,
  },
  {
    name: "get_day_summary",
    description: "Resumen del día actual: tareas hechas/pendientes, objetivos diarios, progreso de checklists y recaps recientes.",
    input_schema: obj({}),
    strict: true,
  },
  {
    name: "create_note",
    description: "Crea una nota rápida para el usuario.",
    input_schema: obj({ content: { type: "string" }, tags: { type: "array", items: { type: "string" } } }, ["content", "tags"]),
    strict: true,
  },
  {
    name: "create_task",
    description: "Crea una tarea. recurrence: none | daily | weekdays | weekly (days 0-6: varios días = cada uno de esos días; un solo día o vacío = un hábito de una vez por semana). due_date en formato YYYY-MM-DD o null.",
    input_schema: obj(
      {
        title: { type: "string" },
        priority: { type: "string", enum: ["high", "medium", "low"] },
        category: { type: "string" },
        due_date: { type: ["string", "null"] },
        recurrence: { type: "string", enum: ["none", "daily", "weekdays", "weekly"] },
        days: { type: "array", items: { type: "integer" } },
      },
      ["title", "priority", "category", "due_date", "recurrence", "days"],
    ),
    strict: true,
  },
  {
    name: "create_checklist",
    description: "Crea un checklist. Con session_id se añade al checklist de esa sesión; con null se crea como objetivos de hoy.",
    input_schema: obj({ title: { type: "string" }, items: { type: "array", items: { type: "string" } }, session_id: { type: ["string", "null"] } }, ["title", "items", "session_id"]),
    strict: true,
  },
  {
    name: "tag_note",
    description: "Reemplaza las etiquetas de una nota existente (para organizar notas).",
    input_schema: obj({ note_id: { type: "string" }, tags: { type: "array", items: { type: "string" } } }, ["note_id", "tags"]),
    strict: true,
  },
  {
    name: "save_recap",
    description: "Guarda un resumen de la jornada en el Session Recap de la fecha indicada (YYYY-MM-DD). Úsalo sólo si el usuario pide guardar el resumen.",
    input_schema: obj({ date: { type: "string" }, reflection: { type: "string" } }, ["date", "reflection"]),
    strict: true,
  },
];

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schemas = {
  get_tasks: z.object({ only_pending: z.boolean() }),
  get_rules: z.object({ favorites_only: z.boolean(), category: z.string().nullable() }),
  get_notes: z.object({ query: z.string().nullable() }),
  get_sessions: z.object({}),
  get_day_summary: z.object({}),
  create_note: z.object({ content: z.string().min(1).max(4000), tags: z.array(z.string().max(40)).max(12) }),
  create_task: z.object({
    title: z.string().min(1).max(200),
    priority: z.enum(["high", "medium", "low"]),
    category: z.string().max(60),
    due_date: day.nullable(),
    recurrence: z.enum(["none", "daily", "weekdays", "weekly"]),
    days: z.array(z.number().int().min(0).max(6)).max(7),
  }),
  create_checklist: z.object({ title: z.string().max(120), items: z.array(z.string().min(1).max(200)).min(1).max(20), session_id: z.string().nullable() }),
  tag_note: z.object({ note_id: z.string(), tags: z.array(z.string().max(40)).max(12) }),
  save_recap: z.object({ date: day, reflection: z.string().min(1).max(6000) }),
} as const;

export type ToolName = keyof typeof schemas;

/** Runs a tool. Reads resolve against the snapshot; writes are queued as client actions. */
export function runTool(name: string, rawInput: unknown, snap: AISnapshot, actions: AIAction[]): { content: string; isError?: boolean } {
  if (!(name in schemas)) return { content: `Herramienta desconocida: ${name}`, isError: true };
  const parsed = schemas[name as ToolName].safeParse(rawInput);
  if (!parsed.success) return { content: `Entrada inválida: ${parsed.error.message}`, isError: true };
  const input = parsed.data as Record<string, unknown>;
  const json = (v: unknown) => ({ content: JSON.stringify(v) });

  switch (name as ToolName) {
    case "get_tasks":
      return json(input.only_pending ? snap.tasks.filter((t) => !t.doneToday) : snap.tasks);
    case "get_rules": {
      const cat = input.category as string | null;
      return json(snap.rules.filter((r) => (!input.favorites_only || r.favorite) && (!cat || r.category.toLowerCase() === cat.toLowerCase())));
    }
    case "get_notes": {
      const q = (input.query as string | null)?.toLowerCase();
      return json(q ? snap.notes.filter((n) => n.content.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q))) : snap.notes);
    }
    case "get_sessions":
      return json(snap.sessions);
    case "get_day_summary":
      return json({
        today: snap.today,
        tasksDone: snap.tasks.filter((t) => t.doneToday).map((t) => t.title),
        tasksPending: snap.tasks.filter((t) => !t.doneToday).map((t) => ({ title: t.title, priority: t.priority })),
        goals: snap.goals,
        sessions: snap.sessions.map((s) => ({ name: s.name, checklist: `${s.checklistDoneToday}/${s.checklist.length}` })),
        recentRecaps: snap.recaps,
      });
    case "create_note": {
      const i = schemas.create_note.parse(input);
      actions.push({ type: "create_note", content: i.content, tags: i.tags.map((t) => t.replace(/^#/, "").toLowerCase()) });
      return { content: "Nota creada." };
    }
    case "create_task": {
      const i = schemas.create_task.parse(input);
      const recurrence =
        i.recurrence === "weekly" ? { type: "weekly" as const, days: i.days } : ({ type: i.recurrence } as { type: "none" | "daily" | "weekdays" });
      actions.push({ type: "create_task", title: i.title, priority: i.priority, category: i.category || "General", dueDate: i.recurrence === "none" ? i.due_date : null, recurrence });
      return { content: `Tarea «${i.title}» creada.` };
    }
    case "create_checklist": {
      const i = schemas.create_checklist.parse(input);
      const sessionId = i.session_id && snap.sessions.some((s) => s.id === i.session_id) ? i.session_id : null;
      actions.push({ type: "create_checklist", title: i.title, items: i.items, sessionId });
      return { content: sessionId ? "Checklist añadido a la sesión." : "Checklist creado como objetivos de hoy." };
    }
    case "tag_note": {
      const i = schemas.tag_note.parse(input);
      if (!snap.notes.some((n) => n.id === i.note_id)) return { content: "Nota no encontrada.", isError: true };
      actions.push({ type: "tag_note", noteId: i.note_id, tags: i.tags.map((t) => t.replace(/^#/, "")) });
      return { content: "Etiquetas actualizadas." };
    }
    case "save_recap": {
      const i = schemas.save_recap.parse(input);
      actions.push({ type: "save_recap", date: i.date, reflection: i.reflection });
      return { content: "Recap guardado." };
    }
  }
}
