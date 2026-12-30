import type { BoardFont, BoardItem, BoardMark, BoardPattern, DeskMaterial, PadContent, PadNode, PadPaper, StationBoard, StationKind, StationPrefs } from "@/types/domain";

/** What Station is made of: kinds, colours, fonts and the maths of the freehand lines. No React here. */

export const KINDS: { id: StationKind; label: string; color: string }[] = [
  { id: "personal", label: "Personal", color: "#e8b04b" },
  { id: "trading", label: "Trading", color: "#4f8dfd" },
  { id: "gym", label: "Gimnasio", color: "#2fb67c" },
  { id: "study", label: "Estudio", color: "#9b7bff" },
  { id: "other", label: "Otros", color: "#d9705f" },
];
export const KIND_META = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<StationKind, (typeof KINDS)[number]>;
export const FOLDER_COLORS = ["#e8b04b", "#4f8dfd", "#2fb67c", "#9b7bff", "#d9705f", "#e58ab5", "#5bbccb", "#8b93a3"];

/* ---------------------------------- desk ---------------------------------- */

export const DESK_W = 2400;
export const DESK_H = 1500;
export const FOLDER_SIZE = { w: 220, h: 168 };
export const SHEET_SIZE = { w: 176, h: 214 };

export const MATERIALS: { id: DeskMaterial; label: string }[] = [
  { id: "wood", label: "Madera" },
  { id: "marble", label: "Mármol" },
  { id: "leather", label: "Cuero" },
  { id: "matte", label: "Mate" },
];
/** High-resolution pictures in light greys; the colour of the desk goes on top of them. Leather and matte repeat, the others cover the desk. */
export const deskSurface = (p: Pick<StationPrefs, "material" | "color">) => ({
  backgroundColor: p.color,
  backgroundImage: `url(/station/${p.material}-hd.webp)`,
  backgroundBlendMode: "multiply",
});
export const DESK_TILE: Partial<Record<DeskMaterial, number>> = { leather: 680, matte: 512 };
export const DESK_COLORS: { label: string; hex: string }[] = [
  { label: "Roble", hex: "#c9935a" },
  { label: "Nogal", hex: "#8a5a3a" },
  { label: "Ébano", hex: "#4a3a33" },
  { label: "Cerezo", hex: "#a8553d" },
  { label: "Fresno", hex: "#dcc3a0" },
  { label: "Blanco", hex: "#eef0f3" },
  { label: "Grafito", hex: "#4b515c" },
  { label: "Azul noche", hex: "#2f4469" },
  { label: "Verde", hex: "#37594a" },
];
export const DEFAULT_STATION: StationPrefs = { material: "wood", color: "#8a5a3a", lamp: true, plant: true, coffee: true };

const HEX = /^#[0-9a-f]{6}$/i;
export function normalizeStation(p: Partial<StationPrefs> | null | undefined): StationPrefs {
  return {
    material: MATERIALS.some((m) => m.id === p?.material) ? p!.material! : DEFAULT_STATION.material,
    color: p?.color && HEX.test(p.color) ? p.color : DEFAULT_STATION.color,
    lamp: p?.lamp !== false,
    plant: p?.plant !== false,
    coffee: p?.coffee !== false,
  };
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const hits = (a: Box, b: Box, gap = 14) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

/** The free place of the desk closest to (x, y) for something of this size. */
export function freeSpot(x: number, y: number, size: { w: number; h: number }, taken: Box[]): { x: number; y: number } {
  const clampX = (v: number) => Math.min(DESK_W - size.w - 24, Math.max(24, v));
  const clampY = (v: number) => Math.min(DESK_H - size.h - 24, Math.max(24, v));
  const cx = x - size.w / 2;
  const cy = y - size.h / 2;
  for (let r = 0; r < 26; r++)
    for (let i = 0; i < (r ? r * 8 : 1); i++) {
      const a = (i / (r * 8 || 1)) * Math.PI * 2;
      const p = { x: Math.round(clampX(cx + Math.cos(a) * r * 62)), y: Math.round(clampY(cy + Math.sin(a) * r * 62)), ...size };
      if (!taken.some((b) => hits(p, b))) return { x: p.x, y: p.y };
    }
  return { x: Math.round(clampX(cx)), y: Math.round(clampY(cy)) };
}

/** Tidy rows, starting at the top left of the area given. */
export function tidy<T extends { id: string; w: number; h: number }>(things: T[], area: Box, gap = 34): Map<string, { x: number; y: number }> {
  const out = new Map<string, { x: number; y: number }>();
  let x = area.x;
  let y = area.y;
  let row = 0;
  for (const t of things) {
    if (x > area.x && x + t.w > area.x + area.w) {
      x = area.x;
      y += row + gap;
      row = 0;
    }
    out.set(t.id, { x: Math.round(Math.min(x, DESK_W - t.w - 24)), y: Math.round(Math.min(y, DESK_H - t.h - 24)) });
    x += t.w + gap;
    row = Math.max(row, t.h);
  }
  return out;
}

/* --------------------------------- boards --------------------------------- */

export const FONTS: { id: BoardFont; label: string; css: string }[] = [
  { id: "sans", label: "Limpia", css: "var(--font-inter), system-ui, sans-serif" },
  { id: "display", label: "Título", css: "var(--font-display), system-ui, sans-serif" },
  { id: "serif", label: "Libro", css: "var(--font-lora), Georgia, serif" },
  { id: "round", label: "Redonda", css: "var(--font-nunito), system-ui, sans-serif" },
  { id: "mono", label: "Código", css: "var(--font-mono-face), monospace" },
  { id: "hand", label: "A mano", css: "var(--font-hand), cursive" },
];
export const fontCss = (f: BoardFont) => (FONTS.find((x) => x.id === f) ?? FONTS[0]).css;

export const PAPERS = ["#ffe27a", "#ffc48c", "#ffb3c1", "#d7c2ff", "#b5dcff", "#a9ecd0", "#d9efa0", "#ffffff"];
export const INKS = ["#111827", "#ffffff", "#e5484d", "#f2820d", "#e5b800", "#2fa66a", "#2f7bf6", "#8b5cf6", "#e0559b", "#7b8494"];
export const BOARD_COLORS = ["#fbfbf9", "#f4ecdd", "#e9eef6", "#12151c", "#1d3a30", "#1c2740"];
export const PATTERNS: { id: BoardPattern; label: string }[] = [
  { id: "dots", label: "Puntos" },
  { id: "grid", label: "Cuadrícula" },
  { id: "lines", label: "Líneas" },
  { id: "plain", label: "Lisa" },
];
export const MARKS: { id: BoardMark; label: string; color: string }[] = [
  { id: "pin", label: "Chincheta", color: "#e5484d" },
  { id: "star", label: "Estrella", color: "#e5b800" },
  { id: "check", label: "Hecho", color: "#2fa66a" },
  { id: "alert", label: "Atención", color: "#f2820d" },
  { id: "flag", label: "Bandera", color: "#2f7bf6" },
  { id: "heart", label: "Favorito", color: "#e0559b" },
  { id: "up", label: "Sube", color: "#2fa66a" },
  { id: "down", label: "Baja", color: "#e5484d" },
];

export function isDark(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 128;
}
/** Text and lines that read well on this background. */
export const inkOn = (hex: string) => (isDark(hex) ? "#ffffff" : "#111827");

export const newItemId = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 4);

export const newBoard = (over: Partial<StationBoard> = {}): Omit<StationBoard, "id" | "createdAt" | "updatedAt" | "deletedAt"> => ({
  title: "Pizarra sin título",
  kind: "personal",
  folderId: null,
  format: "board",
  pad: null,
  x: 0,
  y: 0,
  background: { color: "#fbfbf9", pattern: "dots" },
  items: [],
  ...over,
});

/**
 * The boards live in the browser's small storage next to everything else (about 5 MB, half of that in Safari),
 * so they have a limit, in characters of JSON. Pictures are apart (see images.ts) and do not count.
 */
export const BOARD_LIMIT = 350_000;
export const STATION_LIMIT = 1_200_000;
export const weigh = (items: BoardItem[]) => JSON.stringify(items).length;

/** Characters a board or a notepad takes. */
export const sizeOfBoard = (b: Pick<StationBoard, "items" | "pad">) => weigh(b.items) + (b.pad?.text ? JSON.stringify(b.pad.text).length : 0);

/* -------------------------------- notepads -------------------------------- */

export const isPad = (b: Pick<StationBoard, "format">) => b.format === "pad";
export const PAPERS_PAD: { id: PadPaper; label: string; paper: string; ink: string; line: string }[] = [
  { id: "white", label: "Blanco", paper: "#ffffff", ink: "#1b1f27", line: "#e3e6eb" },
  { id: "cream", label: "Crema", paper: "#fbf4e4", ink: "#2b241a", line: "#e8dcc2" },
  { id: "lined", label: "Rayado", paper: "#fdfdfb", ink: "#1b1f27", line: "#c9dcf3" },
  { id: "night", label: "Noche", paper: "#15181f", ink: "#e9ecf2", line: "#2a2f3a" },
];
export const paperOf = (id: PadPaper | undefined) => PAPERS_PAD.find((p) => p.id === id) ?? PAPERS_PAD[0];
export const PAD_TITLE = "Bloc sin título";
export const newPad = (): PadContent => ({ text: null, paper: "white", font: "sans", days: {} });

/** The text of a notepad, one entry per paragraph, title or list line. */
export function padLines(node: PadNode | null | undefined): { type: string; text: string; checked?: boolean }[] {
  const out: { type: string; text: string; checked?: boolean }[] = [];
  const plain = (n: PadNode): string => n.text ?? (n.type === "hardBreak" ? " " : (n.content ?? []).map(plain).join(""));
  const walk = (n: PadNode, item?: PadNode) => {
    if (n.type === "paragraph" || n.type === "heading" || n.type === "codeBlock") out.push({ type: n.type === "heading" ? "heading" : item ? item.type! : "paragraph", text: plain(n), checked: item?.attrs?.checked === true });
    else for (const c of n.content ?? []) walk(c, n.type === "listItem" || n.type === "taskItem" ? n : undefined);
  };
  if (node) walk(node);
  return out;
}
export const padLetters = (node: PadNode | null | undefined) => padLines(node).reduce((a, l) => a + l.text.length, 0);

export function boundsOf(items: Box[]): Box | null {
  if (!items.length) return null;
  let x1 = Infinity;
  let y1 = Infinity;
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const i of items) {
    x1 = Math.min(x1, i.x);
    y1 = Math.min(y1, i.y);
    x2 = Math.max(x2, i.x + i.w);
    y2 = Math.max(y2, i.y + i.h);
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/* ------------------------------ freehand lines ------------------------------ */

export type Pt = [number, number];

/** Drops the points that do not change the line (Ramer-Douglas-Peucker). */
export function simplify(pts: Pt[], eps: number): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a];
    const dx = pts[b][0] - ax;
    const dy = pts[b][1] - ay;
    const len = Math.hypot(dx, dy);
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax;
      const py = pts[i][1] - ay;
      const dist = len ? Math.abs(px * dy - py * dx) / len : Math.hypot(px, py);
      if (dist > far) {
        far = dist;
        at = i;
      }
    }
    if (at > 0 && far > eps) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

export function encodePts(pts: Pt[]): string {
  let px = 0;
  let py = 0;
  return pts
    .map(([x, y]) => {
      const ix = Math.round(x * 10);
      const iy = Math.round(y * 10);
      const s = `${ix - px} ${iy - py}`;
      px = ix;
      py = iy;
      return s;
    })
    .join(",");
}
export function decodePts(d: string): Pt[] {
  let x = 0;
  let y = 0;
  return d.split(",").map((s) => {
    const [dx, dy] = s.split(" ").map(Number);
    x += dx || 0;
    y += dy || 0;
    return [x / 10, y / 10];
  });
}
/** Smooth SVG path through the points. */
export function pathOf(pts: Pt[]): string {
  const f = (n: number) => Math.round(n * 10) / 10;
  if (!pts.length) return "";
  if (pts.length === 1) return `M${f(pts[0][0])} ${f(pts[0][1])}l.1 0`;
  let out = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) out += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + pts[i + 1][0]) / 2)} ${f((pts[i][1] + pts[i + 1][1]) / 2)}`;
  const last = pts[pts.length - 1];
  return `${out}L${f(last[0])} ${f(last[1])}`;
}
export function lengthOf(pts: Pt[]): number {
  let n = 0;
  for (let i = 1; i < pts.length; i++) n += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  return n;
}

/* ---------------------------------- links ---------------------------------- */

/** A web address the person typed or pasted, or null. Only http and https. */
export function asUrl(raw: string): string | null {
  const s = raw.trim();
  if (!s || /\s/.test(s)) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : /^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(s) ? `https://${s}` : null;
  if (!full) return null;
  try {
    const u = new URL(full);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^(www|m|music)\./, "");
    const id = host === "youtu.be" ? u.pathname.slice(1) : /^youtube(-nocookie)?\.com$/.test(host) ? (u.searchParams.get("v") ?? /^\/(?:shorts|embed|live)\/([^/]+)/.exec(u.pathname)?.[1]) : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}
export const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
