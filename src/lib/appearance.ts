import type { AppearanceSettings, MonthlySettings, ProgressArea, ThemeMode, ThemeName } from "@/types/domain";

/* Pure defaults + normalizers (safe on server and client). */

export const DEFAULT_APPEARANCE: AppearanceSettings = {
  background: "wallpaper",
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
  photoDim: 0.45,
  wallpaperId: "auto",
  wallpaperOn: true,
  wpBlur: 0,
  wpIntensity: 1,
  wpPosX: 50,
  wpPosY: 50,
  wpScale: 1,
  wpFit: "cover",
  wallpaperCloud: false,
  reflections: 1,
  shadows: 1,
  lighting: 1,
  animations: true,
  animIntensity: 1,
  pageTransitions: true,
  hoverEffects: true,
  cursorEffects: true,
  perfProfile: "balanced",
  rev: 2,
};

export const PROGRESS_AREAS: ProgressArea[] = ["tasks", "goals", "gym", "reading", "journal"];

export const DEFAULT_MONTHLY: MonthlySettings = {
  areas: { tasks: true, goals: true, gym: true, reading: true, journal: true },
  gymPerWeek: 3,
  gymPerMonth: null,
  readingDaysPerWeek: 4,
};

/** Tones of the Oscuro mode. */
export const THEMES: { id: ThemeName; label: string; bg: string; bg2: string }[] = [
  { id: "carbon", label: "Carbón", bg: "5 8 15", bg2: "10 15 27" },
  { id: "midnight", label: "Midnight", bg: "4 6 20", bg2: "10 13 34" },
  { id: "ocean", label: "Océano", bg: "3 14 20", bg2: "8 26 36" },
  { id: "forest", label: "Bosque", bg: "5 14 10", bg2: "11 26 19" },
  { id: "wine", label: "Vino", bg: "16 6 12", bg2: "30 12 22" },
];

/** The three modes shown in Apariencia; `theme` is what selecting the mode stores. */
export const MODES: { id: ThemeMode; label: string; hint: string; theme: ThemeName }[] = [
  { id: "dark", label: "Oscuro", hint: "Negro y carbón, reflejos azul hielo", theme: "carbon" },
  { id: "gray", label: "Gris", hint: "Grafito con reflejos plateados", theme: "graphite" },
  { id: "light", label: "Claro", hint: "Gris muy claro, texto oscuro", theme: "light" },
];

const THEME_IDS: ThemeName[] = ["carbon", "midnight", "graphite", "ocean", "forest", "wine", "light"];
export const normalizeTheme = (t: unknown): ThemeName => (THEME_IDS.includes(t as ThemeName) ? (t as ThemeName) : "carbon");
export const themeMode = (t: ThemeName): ThemeMode => (t === "light" ? "light" : t === "graphite" ? "gray" : "dark");

const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);
const HEX = /^#[0-9a-f]{6}$/i;

const ID = /^[a-z0-9-]{1,40}$/;

export function normalizeAppearance(a: Partial<AppearanceSettings> | undefined | null): AppearanceSettings {
  const x = { ...(a ?? {}) };
  const d = DEFAULT_APPEARANCE;
  // Settings saved before the Liquid Glass update: the old default background (ambient) becomes the new
  // default wallpaper, and the old photo dimming default is lowered to suit wallpapers.
  if (a && !((a.rev ?? 0) >= 2)) {
    if (!a.background || a.background === "ambient") {
      x.background = "wallpaper";
      if (a.photoDim === 0.55) x.photoDim = d.photoDim;
    }
    if (x.lighting == null) x.lighting = a.glow === "off" ? 0 : a.glow === "strong" ? 1.7 : 1;
  }
  return {
    background: oneOf(x.background, ["wallpaper", "photo", "ambient", "aurora", "mesh", "nebula", "solid"] as const, d.background),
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
    wallpaperId: typeof x.wallpaperId === "string" && ID.test(x.wallpaperId) ? x.wallpaperId : d.wallpaperId,
    wallpaperOn: typeof x.wallpaperOn === "boolean" ? x.wallpaperOn : d.wallpaperOn,
    wpBlur: clamp(x.wpBlur, 0, 24, d.wpBlur),
    wpIntensity: clamp(x.wpIntensity, 0.2, 1, d.wpIntensity),
    wpPosX: clamp(x.wpPosX, 0, 100, d.wpPosX),
    wpPosY: clamp(x.wpPosY, 0, 100, d.wpPosY),
    wpScale: clamp(x.wpScale, 1, 2, d.wpScale),
    wpFit: oneOf(x.wpFit, ["cover", "contain"] as const, d.wpFit),
    wallpaperCloud: typeof x.wallpaperCloud === "boolean" ? x.wallpaperCloud : d.wallpaperCloud,
    reflections: clamp(x.reflections, 0, 1.5, d.reflections),
    shadows: clamp(x.shadows, 0, 1.5, d.shadows),
    lighting: clamp(x.lighting, 0, 1.7, d.lighting),
    animations: typeof x.animations === "boolean" ? x.animations : d.animations,
    animIntensity: clamp(x.animIntensity, 0.3, 1.5, d.animIntensity),
    pageTransitions: typeof x.pageTransitions === "boolean" ? x.pageTransitions : d.pageTransitions,
    hoverEffects: typeof x.hoverEffects === "boolean" ? x.hoverEffects : d.hoverEffects,
    cursorEffects: typeof x.cursorEffects === "boolean" ? x.cursorEffects : d.cursorEffects,
    perfProfile: oneOf(x.perfProfile, ["performance", "balanced", "ultra"] as const, d.perfProfile),
    rev: 2,
  };
}

export function normalizeMonthly(m: Partial<MonthlySettings> | undefined | null): MonthlySettings {
  const x = m ?? {};
  const areas = { ...DEFAULT_MONTHLY.areas };
  for (const k of PROGRESS_AREAS) if (typeof x.areas?.[k] === "boolean") areas[k] = x.areas[k];
  return {
    areas,
    gymPerWeek: Math.round(clamp(x.gymPerWeek, 1, 7, DEFAULT_MONTHLY.gymPerWeek)),
    gymPerMonth: typeof x.gymPerMonth === "number" && Number.isFinite(x.gymPerMonth) ? Math.round(clamp(x.gymPerMonth, 1, 31, 12)) : null,
    readingDaysPerWeek: Math.round(clamp(x.readingDaysPerWeek, 1, 7, DEFAULT_MONTHLY.readingDaysPerWeek)),
  };
}

/** Workouts that make a month's gym goal: the user's own, or the weekly goal over the month. */
export const gymMonthTarget = (m: MonthlySettings, daysInMonth: number) =>
  m.gymPerMonth ?? Math.max(1, Math.round((m.gymPerWeek * daysInMonth) / 7));

export const hexToRgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Applies theme, accent, glass, motion and wallpaper settings to <html> as data attributes and CSS variables.
 * Returns the wallpaper URL in use (or null).
 *
 * It is self-contained on purpose: app/layout.tsx serializes it with toString() into the pre-paint script,
 * so the saved look is applied before the first paint (no flash). It must not reference anything outside
 * its own body, and it accepts raw (not normalized) saved settings.
 */
export function applyLook(d: HTMLElement, s: any, photo: string | null): string | null {
  const a = (s && s.appearance) || {};
  const theme = (s && s.theme) || "carbon";
  const mode = theme === "light" ? "light" : theme === "graphite" ? "gray" : "dark";
  const num = function (v: any, lo: number, hi: number, def: number) {
    return typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
  };
  const legacy = !(a.rev >= 2);
  let bg = a.background || "wallpaper";
  let dim = num(a.photoDim, 0, 0.9, 0.45);
  if (legacy && bg === "ambient") {
    bg = "wallpaper";
    if (dim === 0.55) dim = 0.45;
  }
  const anim = a.animations !== false && !(s && s.reduceMotion);
  const ds = d.dataset;
  ds.theme = theme;
  ds.mode = mode;
  ds.accent = (s && s.accent) || "blue";
  ds.reduceMotion = String(!anim);
  ds.card = a.card || "glass";
  ds.grid = String(a.grid !== false);
  ds.noise = String(a.noise !== false);
  ds.perf = a.perfProfile === "performance" || a.perfProfile === "ultra" ? a.perfProfile : "balanced";
  ds.hover = String(anim && a.hoverEffects !== false);
  ds.cursor = String(a.cursorEffects !== false);
  ds.pageAnim = String(anim && a.pageTransitions !== false);
  const y = d.style;
  const set = function (k: string, v: string) {
    y.setProperty(k, v);
  };
  const glow = a.glow === "off" ? 0 : a.glow === "strong" ? 1.7 : 1;
  set("--card-alpha", String(num(a.cardOpacity, 0.2, 1, 0.55)));
  set("--card-blur", num(a.cardBlur, 0, 40, 22) + "px");
  set("--radius", num(a.radius, 0.25, 2, 1.25) + "rem");
  set("--glow-k", String(num(a.lighting, 0, 1.7, glow)));
  set("--refl-k", String(num(a.reflections, 0, 1.5, 1)));
  set("--shadow-k", String(num(a.shadows, 0, 1.5, 1)));
  set("--motion-k", String(num(a.animIntensity, 0.3, 1.5, 1)));
  set("--font-size", num(a.fontSize, 14, 18, 16) + "px");
  set("--wp-dim", String(dim));
  set("--wp-blur", num(a.wpBlur, 0, 24, 0) + "px");
  set("--wp-opacity", String(num(a.wpIntensity, 0.2, 1, 1)));
  set("--wp-x", num(a.wpPosX, 0, 100, 50) + "%");
  set("--wp-y", num(a.wpPosY, 0, 100, 50) + "%");
  set("--wp-scale", String(num(a.wpScale, 1, 2, 1)));
  set("--wp-size", a.wpFit === "contain" ? "contain" : "cover");
  // custom accents; very light ones are darkened in Claro mode so they stay readable
  const rgb = function (x: string) {
    const n = parseInt(x.slice(1), 16);
    let c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    if (mode === "light" && 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] > 150) c = c.map(function (v) { return Math.round(v * 0.55); });
    return c.join(" ");
  };
  const hex = /^#[0-9a-f]{6}$/i;
  if (hex.test(a.accentHex || "")) set("--accent", rgb(a.accentHex));
  else y.removeProperty("--accent");
  if (hex.test(a.accent2Hex || "")) set("--accent-2", rgb(a.accent2Hex));
  else y.removeProperty("--accent-2");
  let url: string | null = null;
  if (a.wallpaperOn !== false) {
    if (bg === "photo" && photo) url = photo;
    else if (bg === "wallpaper") {
      const id = a.wallpaperId && a.wallpaperId !== "auto" ? String(a.wallpaperId) : mode === "light" ? "liquid-pearl" : mode === "gray" ? "liquid-graphite" : "liquid-dark";
      if (/^[a-z0-9-]{1,40}$/.test(id)) url = "/wallpapers/" + id + ".webp";
    }
  }
  ds.bg = bg === "photo" && !photo ? "ambient" : bg;
  ds.wp = String(!!url);
  if (url) set("--wp-url", 'url("' + url + '")');
  else y.removeProperty("--wp-url");
  return url;
}
