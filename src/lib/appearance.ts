import type { AppearanceSettings, MonthlySettings, ProgressArea, ThemeName } from "@/types/domain";

/* Pure defaults + normalizers (safe on server and client). */

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  background: "ambient",
  grid: true,
  noise: true,
  card: "glass",
  cardOpacity: 0.55,
  cardBlur: 22,
  radius: 1.25,
  glow: "soft",
  accentHex: null,
  accent2Hex: null,
  fontSize: 16,
  photoDim: 0.55,
};

export const PROGRESS_AREAS: ProgressArea[] = ["tasks", "goals", "gym", "reading", "journal"];

export const DEFAULT_MONTHLY: MonthlySettings = {
  areas: { tasks: true, goals: true, gym: true, reading: true, journal: true },
  gymPerWeek: 3,
  readingDaysPerWeek: 4,
};

export const THEMES: { id: ThemeName; label: string; bg: string; bg2: string }[] = [
  { id: "carbon", label: "Carbón", bg: "5 8 15", bg2: "10 15 27" },
  { id: "midnight", label: "Midnight", bg: "4 6 20", bg2: "10 13 34" },
  { id: "graphite", label: "Grafito", bg: "12 12 14", bg2: "22 22 26" },
  { id: "ocean", label: "Océano", bg: "3 14 20", bg2: "8 26 36" },
  { id: "forest", label: "Bosque", bg: "5 14 10", bg2: "11 26 19" },
  { id: "wine", label: "Vino", bg: "16 6 12", bg2: "30 12 22" },
];

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const HEX = /^#[0-9a-f]{6}$/i;

export function normalizeAppearance(a: Partial<AppearanceSettings> | undefined | null): AppearanceSettings {
  const x = a ?? {};
  const d = DEFAULT_APPEARANCE;
  return {
    background: oneOf(x.background, ["ambient", "aurora", "mesh", "nebula", "solid", "photo"] as const, d.background),
    grid: typeof x.grid === "boolean" ? x.grid : d.grid,
    noise: typeof x.noise === "boolean" ? x.noise : d.noise,
    card: oneOf(x.card, ["glass", "frosted", "solid", "outline"] as const, d.card),
    cardOpacity: clamp(x.cardOpacity, 0.2, 1, d.cardOpacity),
    cardBlur: clamp(x.cardBlur, 0, 40, d.cardBlur),
    radius: clamp(x.radius, 0.25, 2, d.radius),
    glow: oneOf(x.glow, ["off", "soft", "strong"] as const, d.glow),
    accentHex: typeof x.accentHex === "string" && HEX.test(x.accentHex) ? x.accentHex : null,
    accent2Hex: typeof x.accent2Hex === "string" && HEX.test(x.accent2Hex) ? x.accent2Hex : null,
    fontSize: oneOf(x.fontSize as never, [14, 15, 16, 17, 18] as never[], d.fontSize as never),
    photoDim: clamp(x.photoDim, 0, 0.9, d.photoDim),
  };
}

export function normalizeMonthly(m: Partial<MonthlySettings> | undefined | null): MonthlySettings {
  const x = m ?? {};
  const areas = { ...DEFAULT_MONTHLY.areas };
  for (const k of PROGRESS_AREAS) if (typeof x.areas?.[k] === "boolean") areas[k] = x.areas[k];
  return {
    areas,
    gymPerWeek: Math.round(clamp(x.gymPerWeek, 1, 7, DEFAULT_MONTHLY.gymPerWeek)),
    readingDaysPerWeek: Math.round(clamp(x.readingDaysPerWeek, 1, 7, DEFAULT_MONTHLY.readingDaysPerWeek)),
  };
}

export const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

/** Data attributes and CSS variables on <html>; mirrored by the pre-paint script in app/layout.tsx. */
export function applyAppearance(d: HTMLElement, a: AppearanceSettings, photo: string | null) {
  d.dataset.bg = a.background === "photo" && !photo ? "ambient" : a.background;
  d.dataset.card = a.card;
  d.dataset.grid = String(a.grid);
  d.dataset.noise = String(a.noise);
  const st = d.style;
  st.setProperty("--card-alpha", String(a.cardOpacity));
  st.setProperty("--card-blur", `${a.cardBlur}px`);
  st.setProperty("--radius", `${a.radius}rem`);
  st.setProperty("--glow-k", a.glow === "off" ? "0" : a.glow === "strong" ? "1.7" : "1");
  st.setProperty("--font-size", `${a.fontSize}px`);
  st.setProperty("--photo-dim", String(a.photoDim));
  if (a.accentHex) st.setProperty("--accent", hexToRgb(a.accentHex));
  else st.removeProperty("--accent");
  if (a.accent2Hex) st.setProperty("--accent-2", hexToRgb(a.accent2Hex));
  else st.removeProperty("--accent-2");
  if (a.background === "photo" && photo) st.setProperty("--bg-photo", `url("${photo}")`);
  else st.removeProperty("--bg-photo");
}
