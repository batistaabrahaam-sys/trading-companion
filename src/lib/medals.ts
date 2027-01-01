"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { addMonths, monthLabel, type MonthKey } from "@/lib/progress/pins";
import { getSupabase } from "@/lib/supabase/client";
import { useSyncStatus } from "@/lib/sync/status";

/**
 * Medals: every two months the best average of the month's progress wins one, with a week of Iglu Member. The database
 * counts what was noted in its moment and the founding team approves the winner (migrations 0029 and 0030); the app only
 * sends how the month goes.
 */
export const FIRST_MEDAL: MonthKey = "2027-01";
/** first month of the two that `m` belongs to */
export const periodOf = (m: MonthKey): MonthKey => `${m.slice(0, 5)}${String(Math.floor((Number(m.slice(5)) - 1) / 2) * 2 + 1).padStart(2, "0")}`;
/** "enero y febrero de 2027" */
export const periodLabel = (p: MonthKey) => `${monthLabel(p, { year: false })} y ${monthLabel(addMonths(p, 1), { year: false })} de ${p.slice(0, 4)}`.toLowerCase();

export interface Standing {
  period: MonthKey;
  /** different days with new records in the two months, and how many are needed to win */
  done: number;
  need: number;
  /** null: nothing that counts yet */
  place: number | null;
  of: number;
}
export interface Medal {
  user_id: string;
  period: MonthKey;
  score: number;
}

interface State {
  email: string | null;
  me: string | null;
  medals: Medal[];
  standing: Standing | null;
}
const useStore = create<State>(() => ({ email: null, me: null, medals: [], standing: null }));
let loading: string | null = null;

async function load(email: string) {
  const sb = getSupabase();
  if (!sb || loading === email) return;
  loading = email;
  const [{ data: s }, { data, error }] = await Promise.all([sb.auth.getSession(), sb.from("app_medals").select("user_id, period, score").order("period", { ascending: false })]);
  loading = null;
  if (error || useSyncStatus.getState().email !== email) return;
  useStore.setState((p) => ({ email, me: s.session?.user.id ?? null, medals: data as Medal[], standing: p.email === email ? p.standing : null }));
}

/** Sends the progress of a month, 0-100. False when it could not be sent. */
export async function reportProgress(month: MonthKey, score: number): Promise<boolean> {
  const { email } = useSyncStatus.getState();
  const { data, error } = await getSupabase()!.rpc("app_progress_report", { p_month: month, p_score: score });
  if (error || useSyncStatus.getState().email !== email) return false;
  const now = data as Standing;
  useStore.setState((p) => (p.standing && p.standing.period > now.period ? p : { standing: now }));
  return true;
}

function useReady() {
  const email = useSyncStatus((s) => (s.mode === "cloud" ? s.email : null));
  const ready = useStore((s) => s.email === email);
  useEffect(() => {
    if (email && !ready) void load(email);
  }, [email, ready]);
  return email !== null && ready;
}

export function useStanding(period: MonthKey): Standing | null {
  const ready = useReady();
  const s = useStore((x) => x.standing);
  return ready && s?.period === period ? s : null;
}
const NONE: Medal[] = [];
/** Medals of someone, newest first; `null` = the signed-in person. */
export function useMedals(id: string | null): Medal[] {
  const ready = useReady();
  const me = useStore((s) => s.me);
  const all = useStore((s) => s.medals);
  const who = id ?? me;
  return ready && who && all.length ? all.filter((m) => m.user_id === who) : NONE;
}

// ---- for the founding team
export interface MedalRow {
  user_id: string;
  score: number;
  days: number;
  actions: number;
  /** most records added in one day */
  top_day: number | null;
  /** workouts written down days later: they do not count */
  late: number;
  /** tasks made and finished within ten minutes: they do not count */
  quick: number;
}
export interface MedalReview {
  period: MonthKey;
  status: "review" | "running";
  need: number;
  people: MedalRow[];
}
const MESSAGES: Record<string, string> = {
  "admin:forbidden": "Solo el equipo fundador puede hacer esto.",
  "medal:own": "No puedes decidir sobre tu propia medalla. Le toca a otra persona del equipo.",
  "medal:not_pending": "Otra persona del equipo ya lo decidió.",
  "medal:not_first": "Primero hay que decidir sobre quien va en primer puesto.",
};
const fail = (e: { message?: string }) => new Error(MESSAGES[e.message ?? ""] ?? "No se pudo conectar. Inténtalo de nuevo.");
export async function loadMedalReviews(): Promise<MedalReview[]> {
  const { data, error } = await getSupabase()!.rpc("app_medal_admin");
  if (error) throw fail(error);
  return data as MedalReview[];
}
/** What makes a row worth a second look. */
export function warnings(r: MedalRow): string[] {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  return [
    ...(r.top_day && r.actions >= 10 && r.top_day / r.actions >= 0.3 ? [`${r.top_day} de sus ${r.actions} registros llegaron en un solo día`] : []),
    ...(r.late ? [`${n(r.late, "entreno anotado", "entrenos anotados")} días después (no cuentan)`] : []),
    ...(r.quick ? [`${n(r.quick, "tarea creada y terminada", "tareas creadas y terminadas")} en menos de 10 minutos (no cuentan)`] : []),
  ];
}
export async function decideMedal(period: MonthKey, user: string, ok: boolean) {
  const { error } = await getSupabase()!.rpc("app_medal_decide", { p_period: period, p_user: user, p_ok: ok });
  if (error) throw fail(error);
  const { email } = useSyncStatus.getState();
  if (email) await load(email);
}
