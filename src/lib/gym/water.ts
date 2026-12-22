import type { ISODate, WaterLog } from "@/types/domain";

/**
 * Daily water goal. The base is the EFSA adequate intake for adults in moderate temperature and
 * activity (2.5 L men, 2.0 L women; it counts water from every drink and food).
 * The heat adjustment is this app's own simple rule, not an official figure.
 */
export const WATER_BASE = { man: 2500, woman: 2000 } as const;
export const HEAT_FROM = 25;
const ML_PER_DEGREE = 100;
const HEAT_MAX = 1500;
export const OWN_MIN = 1000;
export const OWN_MAX = 5000;
const DAY_MAX = 15000;
/** Days of history kept in the synced settings. */
const KEEP_DAYS = 60;

export const DEFAULT_WATER: WaterLog = { base: "man", ownMl: 2500, days: {} };

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v))) : null);

export function normalizeWater(w: Partial<WaterLog> | undefined | null): WaterLog {
  const days: WaterLog["days"] = {};
  for (const key of Object.keys(w?.days ?? {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-KEEP_DAYS)) {
    const d = w!.days![key];
    days[key] = { ml: num(d?.ml, 0, DAY_MAX) ?? 0, goal: num(d?.goal, OWN_MIN, OWN_MAX + HEAT_MAX) ?? DEFAULT_WATER.ownMl, temp: num(d?.temp, -50, 60) };
  }
  return {
    base: w?.base === "woman" || w?.base === "own" ? w.base : "man",
    ownMl: num(w?.ownMl, OWN_MIN, OWN_MAX) ?? DEFAULT_WATER.ownMl,
    days,
  };
}

export const baseMl = (w: WaterLog) => (w.base === "own" ? w.ownMl : WATER_BASE[w.base]);

/** Extra water for a hot day: 100 ml per degree above 25 °C, up to 1.5 L. */
export const heatMl = (temp: number | null) => (temp == null ? 0 : Math.min(HEAT_MAX, Math.max(0, Math.round(temp) - HEAT_FROM) * ML_PER_DEGREE));

export const waterGoal = (w: WaterLog, temp: number | null) => baseMl(w) + heatMl(temp);

/** Changes one day (and optionally the base) and stores the goal that day had. */
export function patchWater(w: WaterLog, day: ISODate, patch: { addMl?: number; temp?: number | null; base?: WaterLog["base"]; ownMl?: number }): WaterLog {
  const next = normalizeWater({ ...w, base: patch.base ?? w.base, ownMl: patch.ownMl ?? w.ownMl });
  const cur = w.days[day];
  const temp = patch.temp === undefined ? (cur?.temp ?? null) : patch.temp;
  const ml = Math.max(0, (cur?.ml ?? 0) + (patch.addMl ?? 0));
  return normalizeWater({ ...next, days: { ...w.days, [day]: { ml, temp, goal: waterGoal(next, temp) } } });
}

/** 2250 -> "2,25" */
export const liters = (ml: number) => (ml / 1000).toLocaleString("es", { maximumFractionDigits: 2 });

/* -------------------------------- temperature ------------------------------- */

/** Approximate place (about 10 km), kept only on this device. */
const PLACE_KEY = "tc-water-place";
interface Place {
  lat: number;
  lon: number;
}

export function savedPlace(): Place | null {
  try {
    const p = JSON.parse(localStorage.getItem(PLACE_KEY) ?? "null") as Place | null;
    return p && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? p : null;
  } catch {
    return null;
  }
}

export function forgetPlace() {
  try {
    localStorage.removeItem(PLACE_KEY);
  } catch {}
}

/** Asks the browser for the location (shows its permission prompt) and remembers it rounded. */
export function askPlace(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) return reject(new Error("Este dispositivo no permite usar la ubicación."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const p = { lat: Math.round(coords.latitude * 10) / 10, lon: Math.round(coords.longitude * 10) / 10 };
        try {
          localStorage.setItem(PLACE_KEY, JSON.stringify(p));
        } catch {}
        resolve(p);
      },
      (e) => reject(new Error(e.code === 1 ? "No diste permiso de ubicación. Puedes escribir la temperatura a mano." : "No se pudo obtener tu ubicación. Escribe la temperatura a mano.")),
      { timeout: 15_000, maximumAge: 3_600_000 },
    );
  });
}

/** Today's maximum "feels like" temperature (Open-Meteo, no account or key). */
export async function fetchMaxTemp({ lat, lon }: Place, signal?: AbortSignal): Promise<number> {
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=apparent_temperature_max&timezone=auto&forecast_days=1`, { signal });
  const data = res.ok ? ((await res.json()) as { daily?: { apparent_temperature_max?: unknown[] } }) : null;
  const t = data?.daily?.apparent_temperature_max?.[0];
  if (typeof t !== "number") throw new Error("No se pudo leer la temperatura. Escríbela a mano.");
  return Math.round(t);
}
