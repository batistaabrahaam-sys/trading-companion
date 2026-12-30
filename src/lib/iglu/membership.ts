"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { canAdmin, roleNow, useMyRole } from "@/lib/roles";
import { alive, useAppStore } from "@/lib/store";
import { dayKey } from "@/lib/time";

/**
 * Iglu Member, the paid membership.
 *
 * It is OFF for everyone: nobody is limited and nobody else sees it. While it is off, the founders can look at the app
 * as a free user or as a member; the choice stays on their device. To launch it, what `useIgluView` returns has to come
 * from the subscription kept in the database, and the server has to refuse on its own what a free user may not do:
 * these checks only draw the limits.
 */
export const PRICE = "15 USD al mes";
export const TRIAL_DAYS = 30;

export type IgluView = "off" | "free" | "ended" | "member";
export type CardStyle = "silver" | "black";
export type Frame = "none" | "chrome" | "ice" | "aurora" | "gold";

export type Limited = "folders" | "markets" | "books" | "tasks" | "workouts" | "challenges";
export const LIMITS: Record<Limited, { max: number; monthly?: boolean; label: string; full: string }> = {
  folders: { max: 4, label: "Carpetas en Station", full: "Ya tienes 4 carpetas" },
  markets: { max: 2, label: "Mercados en Sesiones", full: "Ya tienes 2 mercados" },
  books: { max: 2, label: "Libros", full: "Ya tienes 2 libros" },
  tasks: { max: 7, monthly: true, label: "Tareas nuevas al mes", full: "Ya creaste 7 tareas este mes" },
  workouts: { max: 15, monthly: true, label: "Entrenos al mes", full: "Ya registraste 15 entrenos este mes" },
  challenges: { max: 1, label: "Retos a la vez", full: "Ya participas en un reto" },
};
/** Whole sections for members. Station is open during the first month. */
export const SECTIONS: { path: string; label: string; trial?: boolean }[] = [
  { path: "/app/calendar", label: "Calendario" },
  { path: "/app/routines", label: "Rutinas" },
  { path: "/app/social/communities", label: "Comunidades" },
  { path: "/app/station", label: "Station", trial: true },
];

interface Preview {
  view: IgluView;
  card: CardStyle;
  frame: Frame;
}
export const useIgluPreview = create<Preview>()(persist((): Preview => ({ view: "off", card: "silver", frame: "chrome" }), { name: "tc-iglu-preview" }));

/** The window with the card. `why` is what the person was trying to do. */
export const useIgluDialog = create<{ open: boolean; why: string | null }>(() => ({ open: false, why: null }));
export const openIglu = (why: string | null = null) => useIgluDialog.setState({ open: true, why });

/** Whether this person may see that the membership exists. */
export const useIgluVisible = () => canAdmin(useMyRole());

export function useIgluView(): IgluView {
  const view = useIgluPreview((s) => s.view);
  return useIgluVisible() ? view : "off";
}
const viewNow = (): IgluView => (canAdmin(roleNow()) ? useIgluPreview.getState().view : "off");
const limited = (v: IgluView) => v === "free" || v === "ended";

/** How many of these the person has: alive ones, and only the ones made this month when the limit is monthly. */
function countOf(kind: Exclude<Limited, "challenges">): number {
  const s = useAppStore.getState();
  const month = (iso: string) => dayKey(new Date(iso), s.settings.timezone).slice(0, 7);
  const now = month(new Date().toISOString());
  switch (kind) {
    case "folders":
      return alive(s.stationFolders).length;
    case "markets":
      return alive(s.sessions).length;
    case "books":
      return alive(s.books).length;
    case "tasks":
      return alive(s.tasks).filter((t) => month(t.createdAt) === now).length;
    case "workouts":
      return alive(s.gymWorkouts).filter((w) => w.date.slice(0, 7) === now).length;
  }
}

/**
 * Whether one more can be made; if not, explains why. Nothing that already exists is touched or hidden: only new ones
 * are held back. `more` is how many would be added.
 */
export function allow(kind: Limited, more = 1, count = kind === "challenges" ? 0 : countOf(kind)): boolean {
  if (!limited(viewNow()) || count + more <= LIMITS[kind].max) return true;
  openIglu(LIMITS[kind].full);
  return false;
}

/** The section that is closed at this address, if any. */
export function lockedSection(pathname: string, view: IgluView) {
  if (!limited(view)) return null;
  return SECTIONS.find((s) => (pathname === s.path || pathname.startsWith(`${s.path}/`)) && (!s.trial || view === "ended")) ?? null;
}
