"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { addMonths, monthLabel, type MonthKey } from "@/lib/progress/pins";
import { getSupabase } from "@/lib/supabase/client";
import { useSyncStatus } from "@/lib/sync/status";

/**
 * Medals: every two months the best average of the month's progress wins one, with a week of Iglu Member. The database
 * decides (migration 0029); the app only sends how the month goes.
 */
export const FIRST_MEDAL: MonthKey = "2027-01";
/** first month of the two that `m` belongs to */
export const periodOf = (m: MonthKey): MonthKey => `${m.slice(0, 5)}${String(Math.floor((Number(m.slice(5)) - 1) / 2) * 2 + 1).padStart(2, "0")}`;
/** "enero y febrero de 2027" */
export const periodLabel = (p: MonthKey) => `${monthLabel(p, { year: false })} y ${monthLabel(addMonths(p, 1), { year: false })} de ${p.slice(0, 4)}`.toLowerCase();

export interface Standing {
  period: MonthKey;
  /** things done in the two months, and how many are needed to take part */
  done: number;
  need: number;
  /** null: not taking part yet */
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
