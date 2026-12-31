import { z } from "zod";

/** Pages the assistant can open. The keys are what the model answers with. */
export const VOICE_PAGES = {
  inicio: { href: "/app", label: "Inicio" },
  progreso: { href: "/app/progress", label: "Mi progreso" },
  pinguino: { href: "/app/pet", label: "Mi pingüino" },
  social: { href: "/app/social", label: "Social Hub" },
  mensajes: { href: "/app/social/messages", label: "Mensajes" },
  comunidades: { href: "/app/social/communities", label: "Comunidades" },
  retos: { href: "/app/social/challenges", label: "Retos" },
  cerca: { href: "/app/nearby", label: "Personas cerca" },
  trading: { href: "/app/trading", label: "Días tradeados" },
  reglas: { href: "/app/rules", label: "Reglas" },
  recap: { href: "/app/recap", label: "Session Recap" },
  semana: { href: "/app/review", label: "Revisión semanal" },
  ict: { href: "/app/knowledge", label: "ICT Knowledge" },
  sesiones: { href: "/app/sessions", label: "Sesiones" },
  rutinas: { href: "/app/routines", label: "Rutinas" },
  tareas: { href: "/app/tasks", label: "Tareas" },
  calendario: { href: "/app/calendar", label: "Calendario" },
  notas: { href: "/app/notes", label: "Notas" },
  station: { href: "/app/station", label: "Station" },
  musica: { href: "/app/music", label: "Music Studio" },
  gym: { href: "/app/gym", label: "Gym Zone" },
  libros: { href: "/app/books", label: "Book Companion" },
  focus: { href: "/app/focus", label: "Focus Mode" },
  widgets: { href: "/app/settings/widgets", label: "Widget Studio" },
  ajustes: { href: "/app/settings", label: "Configuración" },
} as const;
export type VoicePage = keyof typeof VOICE_PAGES;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish().catch(null);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullish().catch(null);
const text = (max: number) => z.string().trim().min(1).transform((s) => s.slice(0, max));
/** 0 and null mean "not said" */
const amount = (max: number) => z.number().positive().max(max).nullish().catch(null);
const MUSCLES = ["chest", "back", "shoulders", "biceps", "triceps", "legs", "abs", "cardio"] as const;

export const voiceAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("task"), title: text(120), date: day, time, repeat: z.enum(["none", "daily", "weekdays"]).catch("none"), priority: z.enum(["low", "medium", "high"]).catch("medium") }),
  z.object({ type: z.literal("task_done"), title: text(120) }),
  z.object({ type: z.literal("trade"), outcome: z.enum(["tp", "sl", "be"]).nullish().catch(null), profit: z.number().min(-10_000_000).max(10_000_000).nullish().catch(null), date: day }),
  z.object({
    type: z.literal("workout"),
    date: day,
    minutes: amount(1440),
    exercises: z
      .array(
        z.object({
          name: text(80),
          muscle: z.enum(MUSCLES),
          sets: amount(20),
          reps: amount(999),
          weight: amount(2500),
          unit: z.enum(["kg", "lb"]).catch("kg"),
          minutes: amount(1440),
          km: amount(1000),
        }),
      )
      .max(15)
      .catch([]),
  }),
  z.object({ type: z.literal("water"), ml: z.number().positive().max(5000) }),
  z.object({ type: z.literal("note"), text: text(2000) }),
  z.object({ type: z.literal("open"), page: z.enum(Object.keys(VOICE_PAGES) as [VoicePage, ...VoicePage[]]) }),
]);
export type VoiceAction = z.infer<typeof voiceAction>;

export interface VoiceResponse {
  /** what the person said */
  text: string;
  actions: VoiceAction[];
  /** orders left today */
  left: number;
}
/** Longest order, in seconds. */
export const VOICE_MAX = 30;
