"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { accountNow, canAdmin, useMemberOf, useMyAccount, useMyId, useRoleOf, useWorn, type Member, type MyAccount, type Worn } from "@/lib/roles";
import { frameOf } from "./frames";
import { alive, useAppStore } from "@/lib/store";
import { useNow } from "@/lib/store/hooks";
import { dayKey } from "@/lib/time";

/**
 * Iglu Member, the paid membership. Who has it is decided by the database (table app_members, migration 0024). What is
 * shared, communities and challenges, is limited there too; the rest is limited here.
 *
 * Payments are not open yet: the founding team gives the membership by hand from the administration panel. Without
 * knowing for sure that someone is not a member (offline, still loading), nothing is closed.
 */
export const PRICE = "15 USD al mes";
export const TRIAL_DAYS = 30;
/** Accounts from before count their first month from here. */
const LAUNCH = "2026-12-30T00:00:00Z";
/** Turns every limit of this file on. The ones of the server are apart. */
const ENFORCED = true;

export type IgluView = "off" | "free" | "ended" | "member";
export type CardStyle = "silver" | "black";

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
  frame: string;
  flag?: string | null;
}
export const useIgluPreview = create<Preview>()(persist((): Preview => ({ view: "off", card: "silver", frame: "chrome" }), { name: "tc-iglu-preview" }));

/** The window with the card. `why` is what the person was trying to do. */
export const useIgluDialog = create<{ open: boolean; why: string | null }>(() => ({ open: false, why: null }));
export const openIglu = (why: string | null = null) => useIgluDialog.setState({ open: true, why });

const trialEnd = (a: MyAccount) => Math.max(Date.parse(LAUNCH), Date.parse(a.joined ?? LAUNCH) || 0) + TRIAL_DAYS * 86_400_000;
function viewOf(a: MyAccount | null, preview: IgluView, now: number): IgluView {
  if (!a) return "off";
  if (canAdmin(a.role)) return preview === "off" ? "member" : preview;
  if (a.member) return "member";
  return !ENFORCED ? "off" : now < trialEnd(a) ? "free" : "ended";
}

export const useIgluVisible = () => useMyAccount() !== null;
/** The founding team can look at the app as someone else would see it. */
export const useCanPreview = () => canAdmin(useMyAccount()?.role ?? null);

export function useIgluView(): IgluView {
  const account = useMyAccount();
  const preview = useIgluPreview((s) => s.view);
  const now = useNow(60_000);
  return now ? viewOf(account, preview, now.getTime()) : "off";
}
const viewNow = () => viewOf(accountNow(), useIgluPreview.getState().view, Date.now());
const limited = (v: IgluView) => v === "free" || v === "ended";

/** Days of Station left for a free account, or null when it does not apply. */
export function useTrialDays(): number | null {
  const account = useMyAccount();
  const view = useIgluView();
  const now = useNow(60_000);
  return account && now && view === "free" ? Math.max(1, Math.ceil((trialEnd(account) - now.getTime()) / 86_400_000)) : null;
}

/** The card of the signed-in person: theirs, or the one chosen in the preview. */
export function useMyCard(): Pick<Member, "card" | "since"> | null {
  const mine = useMyAccount()?.member ?? null;
  const view = useIgluView();
  const preview = useIgluPreview();
  if (view !== "member") return null;
  return preview.view === "member" || !mine ? { card: preview.card, since: mine?.since ?? LAUNCH } : mine;
}

/** The frame someone wears, if any. The ones for members rest while the membership is off. */
export function useFrame(own: boolean, id: string | null): Worn | null {
  const me = useMyId();
  const view = useIgluView();
  const preview = useIgluPreview();
  const who = own ? me : id;
  const worn = useWorn(who);
  const member = useMemberOf(who);
  const role = useRoleOf(who ?? "");
  if (own && preview.view === "member" && view === "member") return { frame: preview.frame, flag: preview.flag ?? null };
  const frame = worn?.frame ?? member?.frame;
  const def = frameOf(frame);
  if (!def || !who) return null;
  const active = own ? view === "member" : !!member || canAdmin(role);
  return def.group === "progress" || def.group === "active" || active ? { frame: def.id, flag: worn?.flag ?? null } : null;
}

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
    case "tasks": {
      // a routine repeated from an earlier month is not a new task
      const all = alive(s.tasks);
      const before = new Set(all.filter((t) => t.recurrence.type !== "none" && month(t.createdAt) < now).map((t) => t.title));
      return all.filter((t) => month(t.createdAt) === now && !(t.recurrence.type !== "none" && before.has(t.title))).length;
    }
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
