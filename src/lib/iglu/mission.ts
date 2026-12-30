"use client";

import { getSupabase } from "@/lib/supabase/client";
import { downscaleImage } from "@/lib/image-tools";
import { uid } from "@/lib/store";

/**
 * First special mission of Gym Zone: 10 workouts in January give one week of Iglu Member. The person asks for it with
 * screenshots and the founding team approves it (migration 0025).
 */
export const MISSION = { id: "gym-2027-01", month: "2027-01", target: 10, lastDay: "2027-02-08", maxFiles: 10 };
const BUCKET = "missions";

export interface Claim {
  status: "pending" | "approved" | "rejected";
  note: string | null;
}
export interface ClaimRow extends Claim {
  user_id: string;
  files: string[];
  created_at: string;
  workouts: number;
  days: number;
  /** written down on the same day or the next one */
  on_time: number;
  member: boolean;
}

const MESSAGES: Record<string, string> = {
  "mission:not_yet": "Tu cuenta todavía no tiene los 10 entrenos de enero. Si acabas de registrarlos, espera a que se sincronicen.",
  "mission:already_sent": "Ya enviaste tus capturas.",
  "mission:closed": "La misión no está abierta ahora.",
  "mission:files": "No se pudieron leer las capturas. Vuelve a elegirlas.",
  "mission:not_pending": "Otra persona del equipo ya la revisó.",
  "admin:forbidden": "Solo el equipo fundador puede hacer esto.",
};
const fail = (e?: { message?: string } | null) => new Error(MESSAGES[e?.message ?? ""] ?? "No se pudo conectar. Inténtalo de nuevo.");
const sb = () => {
  const c = getSupabase();
  if (!c) throw fail();
  return c;
};

export async function myClaim(): Promise<Claim | null> {
  const { data, error } = await sb().from("app_mission_claims").select("status, note").eq("mission", MISSION.id);
  if (error) throw fail(error);
  return (data as Claim[])[0] ?? null;
}

export async function sendClaim(files: File[]) {
  const c = sb();
  const me = (await c.auth.getSession()).data.session?.user.id;
  if (!me) throw fail();
  const sent: string[] = [];
  try {
    for (const f of files.slice(0, MISSION.maxFiles)) {
      const img = await downscaleImage(f, 1600);
      if (!img) throw fail({ message: "mission:files" });
      const path = `${me}/${uid()}`;
      const { error } = await c.storage.from(BUCKET).upload(path, img.blob, { contentType: img.blob.type });
      if (error) throw fail();
      sent.push(path);
    }
    const { error } = await c.rpc("app_mission_claim", { p_files: sent });
    if (error) throw fail(error);
  } catch (e) {
    if (sent.length) void c.storage.from(BUCKET).remove(sent);
    throw e;
  }
}

/** For the founding team. */
export async function loadClaims(): Promise<ClaimRow[]> {
  const { data, error } = await sb().rpc("app_mission_list");
  if (error) throw fail(error);
  return data as ClaimRow[];
}
export async function claimPictures(files: string[]): Promise<string[]> {
  if (!files.length) return [];
  const { data, error } = await sb().storage.from(BUCKET).createSignedUrls(files, 3600);
  if (error) throw fail();
  return data.flatMap((d) => (d.signedUrl ? [d.signedUrl] : []));
}
/** The screenshots are deleted once decided. */
export async function decideClaim(row: ClaimRow, ok: boolean, note: string) {
  const { error } = await sb().rpc("app_mission_decide", { p_user: row.user_id, p_ok: ok, p_note: note || null });
  if (error) throw fail(error);
  if (row.files.length) await sb().storage.from(BUCKET).remove(row.files);
}
