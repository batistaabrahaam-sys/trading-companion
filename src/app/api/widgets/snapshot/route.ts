import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/supabase/config";
import { fromRow } from "@/lib/sync/mapping";
import { buildSnapshot } from "@/lib/widgets/snapshot";
import { defaultWidgetStudio, normalizeWidgetStudio } from "@/lib/widgets/config";
import type { Note, Rule, Settings, Task, TradingSession } from "@/types/domain";
import { DEFAULT_PET } from "@/lib/pet/life";
import { DEFAULT_STATION } from "@/lib/station/model";
import { DEFAULT_WATER } from "@/lib/gym/water";
import { DEFAULT_APPEARANCE, DEFAULT_MONTHLY, DEFAULT_TRADING } from "@/lib/appearance";

/**
 * WidgetSnapshot for native widgets (Android Glance / iOS & macOS WidgetKit).
 * Auth: `Authorization: Bearer <Supabase access token>` of the signed-in user.
 * Row Level Security limits every query to that user's rows. Only available
 * with Supabase (cloud sync); local-mode data never leaves the device.
 * The focus timer is device-local, so `widgets.focus.timer` is null here.
 */
export async function GET(req: Request) {
  const headers = { "cache-control": "private, no-store" };
  if (!isSupabaseConfigured) {
    return Response.json({ error: "Sincronización no configurada en el servidor (Supabase)." }, { status: 503, headers });
  }
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return Response.json({ error: "Falta el token de sesión." }, { status: 401, headers });

  const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: auth, error: authErr } = await sb.auth.getUser(token);
  if (authErr || !auth.user) return Response.json({ error: "Sesión no válida o caducada." }, { status: 401, headers });

  const live = <T,>(table: string) =>
    sb
      .from(table)
      .select("*")
      .is("deleted_at", null)
      .then(({ data, error }) => {
        if (error) throw new Error(error.message);
        return (data ?? []).map((r) => fromRow<T>(r));
      });

  try {
    const [tasks, rules, notes, sessions, profile] = await Promise.all([
      live<Task>("tasks"),
      live<Rule>("rules"),
      live<Note>("notes"),
      live<TradingSession>("sessions"),
      sb.from("profiles").select("settings").eq("id", auth.user.id).maybeSingle(),
    ]);
    const raw = (profile.data?.settings ?? {}) as Partial<Settings>;
    const settings: Settings = {
      displayName: "",
      timezone: raw.timezone ?? "UTC",
      theme: "carbon",
      accent: raw.accent ?? "blue",
      notifications: false,
      widgets: [],
      focusMinutes: raw.focusMinutes ?? 25,
      weekStartsOn: raw.weekStartsOn ?? 1,
      reduceMotion: false,
      tourDone: true,
      widgetStudio: raw.widgetStudio ? normalizeWidgetStudio(raw.widgetStudio) : defaultWidgetStudio(),
      bookReader: { zoom: 1, fontScale: 100, theme: "dark" },
      monthly: DEFAULT_MONTHLY,
      trading: DEFAULT_TRADING,
      water: DEFAULT_WATER,
      pet: DEFAULT_PET,
      station: DEFAULT_STATION,
      showTrading: raw.showTrading !== false,
      pinned: null,
      socialBg: null,
      dock: null,
      seenUpdate: "",
      appearance: DEFAULT_APPEARANCE,
      updatedAt: new Date(0).toISOString(),
    };
    const snap = buildSnapshot({ settings, tasks, rules: settings.showTrading ? rules : [], notes, sessions: settings.showTrading ? sessions : [], focus: null, now: new Date() });
    return Response.json(snap, { headers });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Error al leer los datos." }, { status: 502, headers });
  }
}
