import {
  Home,
  LineChart,
  CalendarRange,
  Clock3,
  CalendarCheck2,
  CalendarDays,
  ListChecks,
  StickyNote,
  Wrench,
  Settings2,
  ShieldCheck,
  NotebookPen,
  BarChart3,
  Crosshair,
  BrainCircuit,
  AppWindow,
  LayoutGrid,
  GraduationCap,
  Headphones,
  Dumbbell,
  Bird,
  BookOpen,
  Trophy,
  Presentation,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

import { isTradingPath } from "@/lib/trading-mode";

export interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  /** one-line description (mobile "Más" sheet, tools hub) */
  hint?: string;
  /** stable hook for the welcome tour */
  tour?: string;
}

export interface NavGroup {
  id: string;
  label: string;
  icon: LucideIcon;
  tour?: string;
  children: NavItem[];
}

export type NavEntry = NavItem | NavGroup;
export const isGroup = (e: NavEntry): e is NavGroup => "children" in e;

/** Main navigation, grouped the way a trader thinks about the day. */
export const NAV_TREE: NavEntry[] = [
  { href: "/app", label: "Inicio", short: "Inicio", icon: Home, tour: "nav-home" },
  { href: "/app/progress", label: "Mi progreso", short: "Progreso", icon: Trophy, hint: "Progreso mensual, pines e historial" },
  { href: "/app/pet", label: "Mi pingüino", short: "Pingüino", icon: Bird, hint: "Tu mascota crece con lo que haces" },
  { href: "/app/social", label: "Social Hub", short: "Social", icon: UsersRound, hint: "Feed, Moments, mensajes y comunidades" },
  {
    id: "trading",
    label: "Mi trading",
    icon: LineChart,
    tour: "nav-trading",
    children: [
      { href: "/app/trading", label: "Días tradeados", short: "Días", icon: CalendarRange, hint: "Contador y objetivo de días de trading" },
      { href: "/app/rules", label: "Reglas", short: "Reglas", icon: ShieldCheck, hint: "Tu Rule Keeper personal" },
      { href: "/app/recap", label: "Session Recap", short: "Recap", icon: NotebookPen, hint: "Reflexión al cerrar la sesión" },
      { href: "/app/review", label: "Revisión semanal", short: "Semana", icon: BarChart3, hint: "Constancia y hábitos" },
      { href: "/app/knowledge", label: "ICT Knowledge", short: "ICT", icon: GraduationCap, hint: "Biblioteca de vídeos con IA" },
    ],
  },
  { href: "/app/sessions", label: "Sesiones", short: "Sesiones", icon: Clock3, tour: "nav-sessions" },
  { href: "/app/routines", label: "Rutinas", short: "Rutinas", icon: CalendarCheck2, hint: "Objetivos, hábitos y recordatorios", tour: "nav-routines" },
  { href: "/app/tasks", label: "Tareas", short: "Tareas", icon: ListChecks, tour: "nav-tasks" },
  { href: "/app/calendar", label: "Calendario", short: "Calendario", icon: CalendarDays, hint: "Tareas, objetivos y recordatorios por día" },
  { href: "/app/notes", label: "Notas", short: "Notas", icon: StickyNote, tour: "nav-notes" },
  { href: "/app/station", label: "Station", short: "Station", icon: Presentation, hint: "Pizarras, blocs de notas y tu escritorio" },
  { href: "/app/music", label: "Music Studio", short: "Música", icon: Headphones, hint: "Busca y escucha música de YouTube" },
  { href: "/app/gym", label: "Gym Zone", short: "Gym", icon: Dumbbell, hint: "Entrenamientos, progreso y pines mensuales" },
  { href: "/app/books", label: "Book Companion", short: "Libros", icon: BookOpen, hint: "Tu biblioteca de trading con IA" },
  {
    id: "tools",
    label: "Herramientas",
    icon: Wrench,
    tour: "nav-tools",
    children: [
      { href: "/app/focus", label: "Focus Mode", short: "Focus", icon: Crosshair, hint: "Temporizador y checklist sin distracciones" },
      { href: "/app/companion", label: "AI Companion", short: "IA", icon: BrainCircuit, hint: "Asistente para organizar tu rutina" },
      { href: "/app/settings/widgets", label: "Widget Studio", short: "Widgets", icon: AppWindow, hint: "Widgets para inicio y escritorio" },
      { href: "/app/tools", label: "Todas las herramientas", short: "Todas", icon: LayoutGrid, hint: "Relojes de mercado y accesos" },
    ],
  },
  { href: "/app/settings", label: "Configuración", short: "Ajustes", icon: Settings2, tour: "nav-settings" },
];

/** The same menu without trading: its pages go, and "Revisión semanal" (which is about habits) stays on its own. */
const NAV_TREE_NO_TRADING: NavEntry[] = NAV_TREE.flatMap((e): NavEntry[] => {
  if (isGroup(e)) return e.id === "trading" ? e.children.filter((c) => !isTradingPath(c.href)) : [e];
  return isTradingPath(e.href) ? [] : [e];
});
export const navTree = (trading: boolean) => (trading ? NAV_TREE : NAV_TREE_NO_TRADING);
/** Every page, flat. */
export const navItems = (trading: boolean): NavItem[] => navTree(trading).flatMap((e) => (isGroup(e) ? e.children : [e]));

/** Mobile dock: 4 pages + "Más" */
export const DOCK_SIZE = 4;
const usualDock = (trading: boolean) => ["/app", trading ? "/app/sessions" : "/app/routines", "/app/tasks", "/app/notes"];

/** The pages of the dock, in order. A chosen page that is hidden or no longer exists gives its place to a usual one. */
export function dock(trading: boolean, chosen: string[] | null = null): string[] {
  const shown = new Set(navItems(trading).map((n) => n.href));
  const out = [...new Set(chosen ?? [])].filter((h) => shown.has(h)).slice(0, DOCK_SIZE);
  for (const h of [...usualDock(trading), "/app/calendar", "/app/progress", "/app/gym"]) {
    if (out.length < DOCK_SIZE && !out.includes(h)) out.push(h);
  }
  return out;
}

/** What is saved: page addresses only. Null = the usual dock. */
export function normalizeDock(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out = [...new Set(v.filter((h): h is string => typeof h === "string" && /^\/app(\/[a-z-]+)*$/.test(h)))].slice(0, DOCK_SIZE);
  return out.length ? out : null;
}

/** Puts a page in a place of the dock. If it was already in another one, they swap. */
export function placeInDock(list: string[], at: number, href: string): string[] {
  const from = list.indexOf(href);
  return list.map((h, i) => (i === at ? href : i === from ? list[at] : h));
}

export function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === "/app";
  // Widget Studio lives under settings: don't light up both
  if (href === "/app/settings") return pathname === href || (pathname.startsWith(href + "/") && !pathname.startsWith("/app/settings/widgets"));
  return pathname === href || pathname.startsWith(href + "/");
}
