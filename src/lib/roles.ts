"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { getSupabase } from "@/lib/supabase/client";
import { useSyncStatus } from "@/lib/sync/status";

/** Kinds of user. The database is the one that decides (migration 0022): these only draw what it says. */
export type Role = "user" | "moderator" | "cofounder" | "founder";
export const ROLE_LABEL: Record<Role, string> = { user: "Usuario Penguin", moderator: "Moderador", cofounder: "Co-Founder", founder: "Founder" };
export const canAdmin = (r: Role | null) => r === "founder" || r === "cofounder";

/** Someone with Iglu Member, as the database says (migration 0024). */
export interface Member {
  user_id: string;
  card: "silver" | "black";
  frame: "none" | "chrome" | "ice" | "aurora" | "gold";
  since: string;
}

interface Roles {
  /** account these were read for */
  email: string | null;
  me: string | null;
  /** only who has a special kind */
  byId: Record<string, Role>;
  /** null: not known (old database or no connection), and then nobody is limited */
  members: Record<string, Member> | null;
  /** when this account was made */
  joined: string | null;
}
const useStore = create<Roles>(() => ({ email: null, me: null, byId: {}, members: null, joined: null }));
let loading: string | null = null;

export async function loadRoles(email: string) {
  const sb = getSupabase();
  if (!sb) return;
  loading = email;
  const [{ data: session }, { data, error }, members] = await Promise.all([sb.auth.getSession(), sb.from("app_roles").select("user_id, role"), sb.from("app_members").select("user_id, card, frame, since")]);
  if (loading !== email) return;
  loading = null;
  if (error) return;
  useStore.setState({
    email,
    me: session.session?.user.id ?? null,
    byId: Object.fromEntries((data as { user_id: string; role: Role }[]).map((r) => [r.user_id, r.role])),
    members: members.error ? null : Object.fromEntries((members.data as Member[]).map((m) => [m.user_id, m])),
    joined: session.session?.user.created_at ?? null,
  });
}

function useLoaded() {
  const email = useSyncStatus((s) => (s.mode === "cloud" ? s.email : null));
  const ready = useStore((s) => s.email === email);
  useEffect(() => {
    if (email && !ready && loading !== email) void loadRoles(email);
  }, [email, ready]);
  return email !== null && ready;
}

/** Kind of the signed-in user, or null without an account or while it loads. */
export function useMyRole(): Role | null {
  const ready = useLoaded();
  const role = useStore((s) => (s.me ? (s.byId[s.me] ?? "user") : null));
  return ready ? role : null;
}

/** The same, outside React. */
export const roleNow = (): Role | null => {
  const { me, email, byId } = useStore.getState();
  return me && email && email === useSyncStatus.getState().email ? (byId[me] ?? "user") : null;
};

/** Kind of anyone in the app, or null while it loads. */
export function useRoleOf(id: string): Role | null {
  const ready = useLoaded();
  const role = useStore((s) => s.byId[id] ?? "user");
  return ready ? role : null;
}

/** What is known of the signed-in person's membership, or null while it is not known. */
export interface MyAccount {
  role: Role;
  member: Member | null;
  joined: string | null;
}
const accountOf = (s: Roles): MyAccount | null => (s.me && s.members ? { role: s.byId[s.me] ?? "user", member: s.members[s.me] ?? null, joined: s.joined } : null);
export function useMyAccount(): MyAccount | null {
  const ready = useLoaded();
  const state = useStore();
  return ready ? accountOf(state) : null;
}
export const accountNow = (): MyAccount | null => {
  const s = useStore.getState();
  return s.email && s.email === useSyncStatus.getState().email ? accountOf(s) : null;
};
export function useMemberOf(id: string | null): Member | null {
  const ready = useLoaded();
  const m = useStore((s) => (id ? (s.members?.[id] ?? null) : null));
  return ready ? m : null;
}
const refresh = async () => {
  const email = useStore.getState().email;
  if (email) await loadRoles(email);
};
/** Gives or takes away Iglu Member by hand. Only the founding team. */
export async function setMember(id: string, on: boolean) {
  const { error } = await getSupabase()!.rpc("app_set_member", { p_user: id, p_on: on });
  if (error) throw fail(error);
  await refresh();
}
export async function setFrame(frame: Member["frame"]) {
  const { error } = await getSupabase()!.rpc("app_set_frame", { p_frame: frame });
  if (error) throw fail(error);
  await refresh();
}

export interface Person {
  id: string;
  name: string | null;
  username: string | null;
  role: Role;
  joined: string;
  last_active: string | null;
  tasks: number;
  workouts: number;
  reading_minutes: number;
  notes: number;
  trading_days: number;
  posts: number;
}

const MESSAGES: Record<string, string> = {
  "admin:forbidden": "Solo el equipo fundador puede hacer esto.",
  "admin:founder": "El tipo del Founder no se cambia desde aquí.",
  "admin:not_found": "Esa cuenta ya no existe.",
};
const fail = (e: { message?: string } | null) => new Error(MESSAGES[e?.message ?? ""] ?? "No se pudo conectar. Inténtalo de nuevo.");

export async function loadPeople(): Promise<Person[]> {
  const sb = getSupabase();
  if (!sb) throw fail(null);
  const { data, error } = await sb.rpc("app_people");
  if (error) throw fail(error);
  return data as Person[];
}

export async function setRole(id: string, role: Role) {
  const { error } = await getSupabase()!.rpc("app_set_role", { p_user: id, p_role: role });
  if (error) throw fail(error);
  const email = useStore.getState().email;
  if (email) await loadRoles(email);
}
