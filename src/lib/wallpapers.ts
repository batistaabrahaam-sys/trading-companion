import type { ThemeMode } from "@/types/domain";

/**
 * Built-in wallpaper gallery. Every image is original artwork rendered by
 * scripts/generate-wallpapers.py (no stock photos, no third-party images):
 * public/wallpapers/{id}.webp (2560x1440) and public/wallpapers/thumbs/{id}.webp (480x270).
 */

export type WallpaperCategory =
  | "liquid"
  | "abstract"
  | "nature"
  | "space"
  | "minimal"
  | "dark"
  | "architecture"
  | "technology";

export interface Wallpaper {
  id: string;
  name: string;
  category: WallpaperCategory;
  /** which mode it suits best (used for the "auto" default and as a hint) */
  tone: ThemeMode;
}

export const WALLPAPER_CATEGORIES: { id: WallpaperCategory; label: string }[] =
  [
    { id: "liquid", label: "Liquid Glass" },
    { id: "abstract", label: "Abstracto" },
    { id: "nature", label: "Naturaleza" },
    { id: "space", label: "Espacio" },
    { id: "minimal", label: "Minimal" },
    { id: "dark", label: "Oscuros" },
    { id: "architecture", label: "Arquitectura" },
    { id: "technology", label: "Tecnología" },
  ];

export const WALLPAPERS: Wallpaper[] = [
  {
    id: "liquid-dark",
    name: "Cromo nocturno",
    category: "liquid",
    tone: "dark",
  },
  {
    id: "liquid-graphite",
    name: "Grafito líquido",
    category: "liquid",
    tone: "gray",
  },
  { id: "liquid-pearl", name: "Perla", category: "liquid", tone: "light" },
  {
    id: "liquid-aurora",
    name: "Aurora líquida",
    category: "liquid",
    tone: "dark",
  },
  { id: "abstract-flow", name: "Flujo", category: "abstract", tone: "dark" },
  { id: "abstract-prism", name: "Prisma", category: "abstract", tone: "dark" },
  { id: "nature-alps", name: "Alpes", category: "nature", tone: "light" },
  {
    id: "nature-lake",
    name: "Lago al atardecer",
    category: "nature",
    tone: "light",
  },
  {
    id: "nature-forest",
    name: "Bosque al alba",
    category: "nature",
    tone: "gray",
  },
  {
    id: "space-moon",
    name: "Luna sobre montañas",
    category: "space",
    tone: "dark",
  },
  { id: "space-nebula", name: "Nebulosa", category: "space", tone: "dark" },
  { id: "space-planet", name: "Planeta", category: "space", tone: "dark" },
  { id: "minimal-dunes", name: "Dunas", category: "minimal", tone: "light" },
  { id: "minimal-fog", name: "Niebla", category: "minimal", tone: "light" },
  { id: "dark-obsidian", name: "Obsidiana", category: "dark", tone: "dark" },
  { id: "dark-ember", name: "Brasas", category: "dark", tone: "dark" },
  {
    id: "arch-skyline",
    name: "Ciudad de noche",
    category: "architecture",
    tone: "dark",
  },
  {
    id: "arch-towers",
    name: "Torres de cristal",
    category: "architecture",
    tone: "light",
  },
  {
    id: "tech-grid",
    name: "Retícula neón",
    category: "technology",
    tone: "dark",
  },
  {
    id: "tech-circuit",
    name: "Circuito",
    category: "technology",
    tone: "dark",
  },
];

export const MODE_WALLPAPER: Record<ThemeMode, string> = {
  dark: "liquid-dark",
  gray: "liquid-graphite",
  light: "liquid-pearl",
};

export const wallpaperSrc = (id: string) => `/wallpapers/${id}.webp`;
export const wallpaperThumb = (id: string) => `/wallpapers/thumbs/${id}.webp`;
export const findWallpaper = (id: string) =>
  WALLPAPERS.find((w) => w.id === id);
/** The gallery id actually shown for a setting ("auto" = the default of the mode). */
export const resolveWallpaperId = (id: string, mode: ThemeMode) =>
  id === "auto" || !findWallpaper(id) ? MODE_WALLPAPER[mode] : id;
