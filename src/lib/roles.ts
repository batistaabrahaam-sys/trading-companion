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
  /** the one worn by who has not chosen any (see `frames`) */
  frame: string;
  since: string;
}

/** The profile frame someone chose (migration 0025). `flag` is a country, only for the frame of flags. */
export interface Worn {
  frame: string;
  flag: string | null;
}
export interface Unlock {
  frame: string;
  kind: "progress" | "special" | "active";
  /** YYYY-MM */
  month: string;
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
  frames: Record<string, Worn>;
  /** frames this account earned; null: not known */
  unlocks: Unlock[] | null;
}
const useStore = create<Roles>(() => ({ email: null, me: null, byId: {}, members: null, joined: null, frames: {}, unlocks: null }));
let loading: string | null = null;

export async function loadRoles(email: string) {
  const sb = getSupabase();
  if (!sb) return;
  loading = email;
  const [{ data: session }, { data, error }, members, frames, unlocks] = await Promise.all([
    sb.auth.getSession(),
    sb.from("app_roles").select("user_id, role"),
    sb.from("app_members").select("user_id, card, frame, since"),
    sb.from("app_frames").select("user_id, frame, flag"),
    sb.from("app_frame_unlocks").select("frame, kind, month"),
  ]);
  if (loading !== email) return;
  loading = null;
  if (error) return;
  useStore.setState({
    email,
    me: session.session?.user.id ?? null,
    byId: Object.fromEntries((data as { user_id: string; role: Role }[]).map((r) => [r.user_id, r.role])),
    members: members.error ? null : Object.fromEntries((members.data as Member[]).map((m) => [m.user_id, m])),
    joined: session.session?.user.created_at ?? null,
    frames: Object.fromEntries(((frames.data ?? []) as (Worn & { user_id: string })[]).map((f) => [f.user_id, { frame: f.frame, flag: f.flag }])),
    unlocks: unlocks.error ? null : (unlocks.data as Unlock[]),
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
export const refreshRoles = async () => {
  const email = useStore.getState().email;
  if (email) await loadRoles(email);
};
/** Gives or takes away Iglu Member by hand. Only the founding team. */
export async function setMember(id: string, on: boolean) {
  const { error } = await getSupabase()!.rpc("app_set_member", { p_user: id, p_on: on });
  if (error) throw fail(error);
  await refreshRoles();
}
export function useWorn(id: string | null): Worn | null {
  const ready = useLoaded();
  const worn = useStore((s) => (id ? (s.frames[id] ?? null) : null));
  return ready ? worn : null;
}
export function useMyId(): string | null {
  const ready = useLoaded();
  const me = useStore((s) => s.me);
  return ready ? me : null;
}
export function useUnlocks(): Unlock[] | null {
  const ready = useLoaded();
  const unlocks = useStore((s) => s.unlocks);
  return ready ? unlocks : null;
}
export async function chooseFrame(frame: string, flag: string | null = null) {
  const { error } = await getSupabase()!.rpc("app_choose_frame", { p_frame: frame, p_flag: flag });
  if (error) throw fail(error);
  await refreshRoles();
}
export async function unlockProgressFrames() {
  const { error } = await getSupabase()!.rpc("app_unlock_progress_frames");
  if (error) throw fail(error);
  await refreshRoles();
}
/** Notes that the person is here today. Gives how many different days there are, up to the five that open three frames. */
export async function checkIn(): Promise<number> {
  const { data, error } = await getSupabase()!.rpc("app_checkin");
  if (error) throw fail(error);
  return data as number;
}
/** This month's special frame, at random. Null when there is none left to get. */
export async function drawFrame(): Promise<string | null> {
  const { data, error } = await getSupabase()!.rpc("app_draw_frame");
  if (error) throw fail(error);
  await refreshRoles();
  return data as string | null;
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
  "iglu:not_member": "Este marco es para Iglu Member.",
  "frames:locked": "Todavía no ganaste este marco.",
  "frames:already_drawn": "Ya abriste el marco de este mes.",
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
