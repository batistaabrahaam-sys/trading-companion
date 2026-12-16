import type { AccentName, ID } from "@/types/domain";

/** The five home-screen / desktop widgets offered by Widget Studio. */
export type StudioWidgetKind = "session" | "tasks" | "focus" | "rule" | "note";
export const STUDIO_KINDS: StudioWidgetKind[] = ["session", "tasks", "focus", "rule", "note"];

export type WidgetSurface = "glass" | "solid" | "minimal";

interface Base {
  enabled: boolean;
  /** null → follow the app accent */
  accent: AccentName | null;
  surface: WidgetSurface;
}

export interface SessionWidgetConfig extends Base {
  showLocalTime: boolean;
  showCountdown: boolean;
  showUpcoming: boolean;
}
export interface TasksWidgetConfig extends Base {
  showCompleted: boolean;
  maxItems: 3 | 5;
}
export interface FocusWidgetConfig extends Base {
  showElapsed: boolean;
}
export interface RuleWidgetConfig extends Base {
  /** null → automatic rule of the day */
  ruleId: ID | null;
  showCategory: boolean;
}
export interface NoteWidgetConfig extends Base {
  /** null → most recently edited note */
  noteId: ID | null;
  showTags: boolean;
}

export interface WidgetStudioConfig {
  session: SessionWidgetConfig;
  tasks: TasksWidgetConfig;
  focus: FocusWidgetConfig;
  rule: RuleWidgetConfig;
  note: NoteWidgetConfig;
}

const base: Base = { enabled: true, accent: null, surface: "glass" };

export const defaultWidgetStudio = (): WidgetStudioConfig => ({
  session: { ...base, showLocalTime: true, showCountdown: true, showUpcoming: true },
  tasks: { ...base, showCompleted: true, maxItems: 3 },
  focus: { ...base, showElapsed: true },
  rule: { ...base, ruleId: null, showCategory: true },
  note: { ...base, noteId: null, showTags: true },
});

/** Fills missing keys (older saved settings, other devices) with defaults. */
export function normalizeWidgetStudio(v: unknown): WidgetStudioConfig {
  const d = defaultWidgetStudio();
  const src = (v && typeof v === "object" ? v : {}) as Partial<Record<StudioWidgetKind, object>>;
  return {
    session: { ...d.session, ...(src.session ?? {}) },
    tasks: { ...d.tasks, ...(src.tasks ?? {}) },
    focus: { ...d.focus, ...(src.focus ?? {}) },
    rule: { ...d.rule, ...(src.rule ?? {}) },
    note: { ...d.note, ...(src.note ?? {}) },
  };
}

export const WIDGET_INFO: Record<StudioWidgetKind, { name: string; description: string; href: string }> = {
  session: { name: "Session Widget", description: "Próxima sesión, hora local y cuenta regresiva.", href: "/app/sessions" },
  tasks: { name: "Tasks Widget", description: "Tareas pendientes y completadas de hoy.", href: "/app/tasks" },
  focus: { name: "Focus Widget", description: "Temporizador, tiempo transcurrido y estado de Focus Mode.", href: "/app/focus" },
  rule: { name: "Rule of the Day", description: "Una regla personal guardada, fija o rotando cada día.", href: "/app/rules" },
  note: { name: "Quick Notes Widget", description: "Una nota guardada y acceso rápido a Quick Notes.", href: "/app/notes" },
};

export const isStudioKind = (k: string): k is StudioWidgetKind => (STUDIO_KINDS as string[]).includes(k);
