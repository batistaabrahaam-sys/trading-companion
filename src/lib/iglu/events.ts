"use client";

import { useEffect } from "react";
import { create } from "zustand";
import { getSupabase } from "@/lib/supabase/client";
import { downscaleImage } from "@/lib/image-tools";
import { isTrained } from "@/lib/gym/progress";
import { stationDays } from "@/lib/station/points";
import { alive, uid, useAppStore } from "@/lib/store";
import { useToday } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { addDaysKey } from "@/lib/time";
import type { ISODate } from "@/types/domain";

/**
 * Events: reaching a target between two dates gives one week of Iglu Member. The founding team makes them in the
 * administration panel (migrations 0026 and 0027). The person asks for the prize with screenshots and the team approves it.
 */
export type EventArea = "gym" | "trading" | "station";
export const AREAS: Record<EventArea, { href: string; section: string; unit: [one: string, many: string]; goal: string }> = {
  gym: { href: "/app/gym", section: "Gym Zone", unit: ["entreno", "entrenos"], goal: "Entrenos que hay que registrar" },
  trading: { href: "/app/trading", section: "Días tradeados", unit: ["día de trading", "días de trading"], goal: "Días con operación registrada" },
  station: { href: "/app/station", section: "Station", unit: ["día en Station", "días en Station"], goal: "Días con algo nuevo en Station" },
};
export const MAX_FILES = 10;
/** it is announced these days before it starts, and the screenshots can be sent these days after it ends */
const BEFORE = 7;
const AFTER = 8;
const BUCKET = "missions";

export interface IgluEvent {
  id: string;
  area: EventArea;
  name: string;
  starts: ISODate;
  ends: ISODate;
  target: number;
}
export interface Claim {
  status: "pending" | "approved" | "rejected";
  note: string | null;
}
export interface AdminEvent extends IgluEvent {
  claims: number;
  approved: number;
}
export interface PendingClaim {
  event: string;
  user_id: string;
  files: string[];
  done: number;
  days: number;
  /** workouts written down on the day or the next one, days traded with TP, SL or BE, or boards and notepads with something new */
  noted: number;
  member: boolean;
}

const MESSAGES: Record<string, string> = {
  "event:not_yet": "Tu cuenta todavía no llega a la meta. Si acabas de registrarlo, espera a que se sincronice.",
  "event:already_sent": "Ya enviaste tus capturas.",
  "event:closed": "Este evento no está abierto ahora.",
  "event:files": "No se pudieron leer las capturas. Vuelve a elegirlas.",
  "event:not_pending": "Otra persona del equipo ya la revisó.",
  "event:past": "Ese evento ya habría terminado. Cambia las fechas.",
  "event:overlap": "Ya hay un evento en esa sección que coincide con esas fechas.",
  "event:bad_value": "Revisa el nombre, las fechas y la meta. Un evento dura como mucho 3 meses.",
  "event:has_claims": "Ya hay personas que enviaron capturas. Solo puedes cambiar el nombre y la fecha final.",
  "event:not_found": "Ese evento ya no existe.",
  "admin:forbidden": "Solo el equipo fundador puede hacer esto.",
};
const fail = (e?: { message?: string } | null) => new Error(MESSAGES[e?.message ?? ""] ?? "No se pudo conectar. Inténtalo de nuevo.");
const sb = () => {
  const c = getSupabase();
  if (!c) throw fail();
  return c;
};

interface Loaded {
  /** account these were read for; null: nothing read */
  email: string | null;
  events: IgluEvent[];
  claims: Record<string, Claim>;
}
const useLoaded = create<Loaded>(() => ({ email: null, events: [], claims: {} }));
let asked = "";

async function load(email: string) {
  const c = sb();
  const [events, claims] = await Promise.all([
    c.from("app_events").select("id, area, name, starts, ends, target").gte("ends", new Date(Date.now() - 12 * 86_400_000).toISOString().slice(0, 10)).order("starts"),
    c.from("app_mission_claims").select("mission, status, note"),
  ]);
  if (useSyncStatus.getState().email !== email) return;
  if (events.error || claims.error) {
    // the next screen that needs them asks again
    asked = "";
    return;
  }
  useLoaded.setState({
    email,
    // an app that was not updated does not know the kinds added later
    events: (events.data as IgluEvent[]).filter((e) => e.area in AREAS),
    claims: Object.fromEntries((claims.data as (Claim & { mission: string })[]).map((x) => [x.mission, { status: x.status, note: x.note }])),
  });
}
export const refreshEvents = () => {
  const { mode, email } = useSyncStatus.getState();
  return mode === "cloud" && email ? load(email).catch(() => {}) : Promise.resolve();
};

/** The events of the signed-in person that are announced, going on, or still taking screenshots. */
export function useEvents(): { event: IgluEvent; claim: Claim | null; phase: "soon" | "on" | "over" }[] {
  const email = useSyncStatus((s) => (s.mode === "cloud" ? s.email : null));
  const today = useToday();
  const state = useLoaded();
  useEffect(() => {
    // once a day for each account, however many places ask for them
    const key = `${email} ${today}`;
    if (!email || !today || asked === key) return;
    asked = key;
    void refreshEvents();
  }, [email, today]);
  if (!today || !email || state.email !== email) return [];
  return state.events
    .filter((e) => today >= addDaysKey(e.starts, -BEFORE) && today < addDaysKey(e.ends, AFTER))
    .map((event) => ({ event, claim: state.claims[event.id] ?? null, phase: today < event.starts ? "soon" : today > event.ends ? "over" : "on" }));
}

/** Pages with an event to do: the red dot goes on them. It goes out when the screenshots are sent or the event ends. */
export function useEventPages(): Set<string> {
  const events = useEvents();
  return new Set(events.filter((e) => e.phase !== "over" && (!e.claim || e.claim.status === "rejected")).map((e) => AREAS[e.event.area].href));
}

/** How much of an event the signed-in person has done. The database counts it again before it takes the request. */
export function useDone(event: IgluEvent): number {
  const today = useToday() ?? "";
  const within = (d: ISODate) => d >= event.starts && d <= event.ends && d <= today;
  return useAppStore((s) => {
    if (event.area === "gym") return alive(s.gymWorkouts).filter((w) => within(w.date) && isTrained(w)).length;
    if (event.area === "station") return stationDays(alive(s.stationBoards), event.starts, event.ends < today ? event.ends : today);
    return new Set(s.settings.trading.days.filter(within)).size;
  });
}

export async function sendClaim(event: string, files: File[]) {
  const c = sb();
  const me = (await c.auth.getSession()).data.session?.user.id;
  if (!me) throw fail();
  const sent: string[] = [];
  try {
    for (const f of files.slice(0, MAX_FILES)) {
      const img = await downscaleImage(f, 1600);
      if (!img) throw fail({ message: "event:files" });
      const path = `${me}/${uid()}`;
      const { error } = await c.storage.from(BUCKET).upload(path, img.blob, { contentType: img.blob.type });
      if (error) throw fail();
      sent.push(path);
    }
    const { error } = await c.rpc("app_event_claim", { p_event: event, p_files: sent });
    if (error) throw fail(error);
  } catch (e) {
    if (sent.length) void c.storage.from(BUCKET).remove(sent);
    throw e;
  }
  useLoaded.setState((s) => ({ claims: { ...s.claims, [event]: { status: "pending", note: null } } }));
}

// ---- for the founding team
export async function loadAdmin(): Promise<{ events: AdminEvent[]; pending: PendingClaim[] }> {
  const { data, error } = await sb().rpc("app_event_admin");
  if (error) throw fail(error);
  return data as { events: AdminEvent[]; pending: PendingClaim[] };
}
export async function claimPictures(files: string[]): Promise<string[]> {
  if (!files.length) return [];
  const { data, error } = await sb().storage.from(BUCKET).createSignedUrls(files, 3600);
  if (error) throw fail();
  return data.flatMap((d) => (d.signedUrl ? [d.signedUrl] : []));
}
/** The screenshots are deleted once decided. */
export async function decideClaim(row: PendingClaim, ok: boolean, note: string) {
  const { error } = await sb().rpc("app_event_decide", { p_user: row.user_id, p_event: row.event, p_ok: ok, p_note: note || null });
  if (error) throw fail(error);
  if (row.files.length) await sb().storage.from(BUCKET).remove(row.files);
}
/** Without an id, makes a new one. */
export async function saveEvent(e: Omit<IgluEvent, "id"> & { id: string | null }) {
  const { error } = await sb().rpc("app_event_save", { p_id: e.id, p_area: e.area, p_name: e.name, p_starts: e.starts, p_ends: e.ends, p_target: e.target });
  if (error) throw fail(error);
  await refreshEvents();
}
export async function deleteEvent(id: string) {
  const { error } = await sb().rpc("app_event_delete", { p_id: id });
  if (error) throw fail(error);
  await refreshEvents();
}
