import "server-only";
import { getServerSupabase } from "./server";
import { isSupabaseConfigured } from "./config";

/**
 * With Supabase enabled, only signed-in users may use server keys (AI, YouTube).
 * Returns null when allowed, or the response to send.
 */
export async function requireUserIfCloud(): Promise<Response | null> {
  if (!isSupabaseConfigured) return null;
  const sb = await getServerSupabase();
  const { data } = (await sb?.auth.getUser()) ?? { data: { user: null } };
  return data.user ? null : Response.json({ error: "Inicia sesión para continuar." }, { status: 401 });
}
