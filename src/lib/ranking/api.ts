"use client";

import { create } from "zustand";
import { getSupabase } from "@/lib/supabase/client";
import type { Board, RankingEntry } from "./compute";

export interface RankingMember {
  name: string;
  gym: boolean;
  trading: boolean;
}
export interface RankingRow {
  pos: number;
  name: string;
  value: number;
  detail: Record<string, number>;
  me: boolean;
}

interface RankingState {
  /** undefined while unknown, null when the user has not joined */
  member: RankingMember | null | undefined;
  /** grows each time new figures are saved, so open boards reload */
  version: number;
}
export const useRanking = create<RankingState>(() => ({ member: undefined, version: 0 }));
export const bumpRanking = () => useRanking.setState((s) => ({ version: s.version + 1 }));

const MESSAGES: Record<string, string> = {
  "ranking:name_taken": "Ese apodo ya está en uso. Prueba con otro.",
  "ranking:bad_name": "El apodo debe tener de 3 a 20 letras o números.",
  "ranking:auth_required": "Inicia sesión para continuar.",
};
export function rankingError(e: unknown) {
  const text = e && typeof e === "object" && "message" in e ? String(e.message) : String(e);
  const code = Object.keys(MESSAGES).find((k) => text.includes(k));
  return code ? MESSAGES[code] : "No se pudo conectar con el ranking. Inténtalo de nuevo.";
}

function client() {
  const c = getSupabase();
  if (!c) throw new Error("ranking:auth_required");
  return c;
}

export async function loadMember() {
  const { data, error } = await client().from("ranking_members").select("name, gym, trading").maybeSingle();
  if (error) throw error;
  useRanking.setState({ member: (data as RankingMember | null) ?? null });
}

/** Joins, changes the choice, or leaves (both areas off), which deletes the user's rows. */
export async function saveMember(m: RankingMember) {
  const { error } = await client().rpc("ranking_join", { p_name: m.name, p_gym: m.gym, p_trading: m.trading });
  if (error) throw error;
  await loadMember();
  bumpRanking();
}

export async function submitEntries(entries: RankingEntry[]) {
  const { error } = await client().rpc("ranking_submit", { p_entries: entries });
  if (error) throw error;
}

export async function loadBoard(board: Board, period: string, sort: string | null): Promise<RankingRow[]> {
  const { data, error } = await client().rpc("ranking_board", { p_board: board, p_period: period, p_sort: sort });
  if (error) throw error;
  return ((data ?? []) as RankingRow[]).map((r) => ({ ...r, pos: Number(r.pos), value: Number(r.value) }));
}
