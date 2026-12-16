import {
  LayoutGrid,
  Clock3,
  ShieldCheck,
  ListChecks,
  StickyNote,
  BrainCircuit,
  NotebookPen,
  Crosshair,
  BarChart3,
  Settings2,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  group: "main" | "reflect" | "system";
}

export const NAV: NavItem[] = [
  { href: "/app", label: "Dashboard", short: "Inicio", icon: LayoutGrid, group: "main" },
  { href: "/app/sessions", label: "Session Planner", short: "Sesiones", icon: Clock3, group: "main" },
  { href: "/app/tasks", label: "Task Manager", short: "Tareas", icon: ListChecks, group: "main" },
  { href: "/app/rules", label: "Rule Keeper", short: "Reglas", icon: ShieldCheck, group: "main" },
  { href: "/app/notes", label: "Quick Notes", short: "Notas", icon: StickyNote, group: "main" },
  { href: "/app/companion", label: "AI Companion", short: "IA", icon: BrainCircuit, group: "main" },
  { href: "/app/focus", label: "Focus Mode", short: "Focus", icon: Crosshair, group: "reflect" },
  { href: "/app/recap", label: "Session Recap", short: "Recap", icon: NotebookPen, group: "reflect" },
  { href: "/app/review", label: "Weekly Review", short: "Semana", icon: BarChart3, group: "reflect" },
  { href: "/app/settings", label: "Ajustes", short: "Ajustes", icon: Settings2, group: "system" },
];

/** Mobile dock: 4 primary + "Más" */
export const DOCK = ["/app", "/app/sessions", "/app/tasks", "/app/companion"];

export function isActive(pathname: string, href: string) {
  return href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(href + "/");
}
