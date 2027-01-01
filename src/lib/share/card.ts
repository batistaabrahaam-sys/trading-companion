import { PIN_META, type PinTier } from "@/lib/progress/pins";
import type { ShareSummary, WorkoutShare } from "./summary";

/**
 * Draws the share cards (the month, and one workout) on a canvas, in the browser, from
 * real data only. Every size is laid out on a 1080 px wide grid and scaled, so a
 * story, a post and a square share one design.
 */

export type CardFormat = "story" | "post" | "square";
export type CardResolution = "hd" | "2k" | "4k";
export type CardStyle = "night" | "aurora" | "sand" | "liquid";
export type CardKind = "month" | "gym";
export type CardFileType = "png" | "jpeg";

export const FORMATS: Record<
  CardFormat,
  { label: string; hint: string; height: number }
> = {
  story: {
    label: "Historia",
    hint: "9:16 · Instagram y WhatsApp",
    height: 1920,
  },
  post: { label: "Post", hint: "4:5 · feed de Instagram", height: 1350 },
  square: { label: "Cuadrado", hint: "1:1 · chats y perfiles", height: 1080 },
};

export const RESOLUTIONS: Record<
  CardResolution,
  { label: string; width: number }
> = {
  hd: { label: "HD", width: 1080 },
  "2k": { label: "2K", width: 1440 },
  "4k": { label: "4K", width: 2160 },
};

interface Palette {
  bg: [string, string, string];
  glowA: string;
  glowB: string;
  text: string;
  muted: string;
  card: string;
  cardLine: string;
  ringTrack: string;
  ring: [string, string];
  grid: string;
  /** Liquid Glass: panels are frosted glass that blur whatever is behind them */
  glass?: boolean;
}

export const STYLES: Record<CardStyle, { label: string; palette: Palette }> = {
  night: {
    label: "Noche",
    palette: {
      bg: ["#070b16", "#0c1328", "#05070f"],
      glowA: "rgba(76,130,255,0.42)",
      glowB: "rgba(146,92,255,0.30)",
      text: "#f4f6fb",
      muted: "rgba(214,222,240,0.62)",
      card: "rgba(255,255,255,0.055)",
      cardLine: "rgba(255,255,255,0.10)",
      ringTrack: "rgba(255,255,255,0.09)",
      ring: ["#5aa2ff", "#a77bff"],
      grid: "rgba(255,255,255,0.035)",
    },
  },
  aurora: {
    label: "Aurora",
    palette: {
      bg: ["#120a24", "#1b0f3a", "#071a22"],
      glowA: "rgba(178,92,255,0.45)",
      glowB: "rgba(40,214,190,0.32)",
      text: "#f7f3ff",
      muted: "rgba(226,214,250,0.62)",
      card: "rgba(255,255,255,0.06)",
      cardLine: "rgba(255,255,255,0.11)",
      ringTrack: "rgba(255,255,255,0.10)",
      ring: ["#c38bff", "#3fe0c5"],
      grid: "rgba(255,255,255,0.04)",
    },
  },
  sand: {
    label: "Arena",
    palette: {
      bg: ["#f6f1e8", "#efe6d6", "#e8ddc9"],
      glowA: "rgba(255,186,120,0.45)",
      glowB: "rgba(120,160,255,0.22)",
      text: "#1d1a16",
      muted: "rgba(52,44,34,0.62)",
      card: "rgba(255,255,255,0.55)",
      cardLine: "rgba(60,44,20,0.10)",
      ringTrack: "rgba(40,30,20,0.10)",
      ring: ["#e0782f", "#7a5cff"],
      grid: "rgba(60,44,20,0.05)",
    },
  },
  liquid: {
    label: "Liquid Glass",
    palette: {
      bg: ["#0a1233", "#1d0f4d", "#04303a"],
      glowA: "rgba(80,150,255,0.75)",
      glowB: "rgba(255,90,190,0.55)",
      text: "#ffffff",
      muted: "rgba(255,255,255,0.74)",
      card: "rgba(255,255,255,0.14)",
      cardLine: "rgba(255,255,255,0.35)",
      ringTrack: "rgba(255,255,255,0.22)",
      ring: ["#ffffff", "#8fd3ff"],
      grid: "rgba(255,255,255,0)",
      glass: true,
    },
  },
};

/* Liquid Glass panels need a blurred copy of the background. It is set at the
   start of each (synchronous) draw pass and cleared at the end. */
let backdrop: HTMLCanvasElement | null = null;

/** Blurred copy of what is on the canvas so far (downscale and upscale: works in every browser, Safari included). */
function blurredCopy(src: HTMLCanvasElement) {
  let cur: HTMLCanvasElement = src;
  for (const div of [4, 4, 3]) {
    const c = document.createElement("canvas");
    c.width = Math.max(4, Math.round(cur.width / div));
    c.height = Math.max(4, Math.round(cur.height / div));
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
    x.drawImage(cur, 0, 0, c.width, c.height);
    cur = c;
  }
  return cur;
}

/** A card surface: plain translucent fill, or frosted Liquid Glass. */
function panel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  p: Palette,
) {
  ctx.save();
  if (p.glass && backdrop) {
    roundRect(ctx, x, y, w, h, r);
    ctx.save();
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(backdrop, 0, 0, W, ctxHeight);
    const tint = ctx.createLinearGradient(x, y, x, y + h);
    tint.addColorStop(0, "rgba(255,255,255,0.26)");
    tint.addColorStop(1, "rgba(255,255,255,0.09)");
    ctx.fillStyle = tint;
    ctx.fillRect(x, y, w, h);
    const sheen = ctx.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.9);
    sheen.addColorStop(0, "rgba(255,255,255,0.22)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    // lit rim: bright top-left, fading, a little light again bottom-right
    const rim = ctx.createLinearGradient(x, y, x + w, y + h);
    rim.addColorStop(0, "rgba(255,255,255,0.85)");
    rim.addColorStop(0.45, "rgba(255,255,255,0.12)");
    rim.addColorStop(1, "rgba(255,255,255,0.4)");
    roundRect(ctx, x + 1, y + 1, w - 2, h - 2, r);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else {
    roundRect(ctx, x, y, w, h, r);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.cardLine;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

/** Height of the card being drawn, in grid units (panel() needs it for the backdrop). */
let ctxHeight = 1920;

const W = 1080;
const PAD = 84;

/** Vertical layout of each format, on the 1080 px grid. */
const LAYOUT: Record<
  CardFormat,
  {
    top: number;
    logo: number;
    afterHeader: number;
    afterLabel: number;
    title: number;
    afterTitle: number;
    ring: number;
    heroPad: number;
    afterHero: number;
    card: number;
    afterStats: number;
    pinRows: number;
    footer: number;
  }
> = {
  story: {
    top: 150,
    logo: 72,
    afterHeader: 110,
    afterLabel: 92,
    title: 96,
    afterTitle: 90,
    ring: 190,
    heroPad: 40,
    afterHero: 70,
    card: 250,
    afterStats: 70,
    pinRows: 2,
    footer: 120,
  },
  post: {
    top: 90,
    logo: 64,
    afterHeader: 56,
    afterLabel: 80,
    title: 84,
    afterTitle: 44,
    ring: 140,
    heroPad: 16,
    afterHero: 34,
    card: 184,
    afterStats: 46,
    pinRows: 1,
    footer: 64,
  },
  square: {
    top: 70,
    logo: 56,
    afterHeader: 40,
    afterLabel: 64,
    title: 70,
    afterTitle: 28,
    ring: 112,
    heroPad: 8,
    afterHero: 26,
    card: 160,
    afterStats: 0,
    pinRows: 0,
    footer: 50,
  },
};

export interface CardFonts {
  display: string;
  body: string;
}

/** Font families the app has loaded (next/font gives them generated names). */
export function readFonts(): CardFonts {
  const probe = (cls: string) => {
    const el = document.createElement("span");
    el.className = cls;
    el.style.position = "absolute";
    el.style.visibility = "hidden";
    document.body.appendChild(el);
    const f = getComputedStyle(el).fontFamily;
    el.remove();
    return f || "system-ui, sans-serif";
  };
  return { display: probe("font-display"), body: probe("font-sans") };
}

let logo: Promise<HTMLImageElement | null> | null = null;
function loadLogo() {
  logo ??= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/icons/icon-192.png";
  });
  return logo;
}

const rgb = (tier: PinTier, a = 1) =>
  `rgba(${PIN_META[tier].color.split(" ").join(",")},${a})`;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max)
    t = t.slice(0, -1);
  return `${t}…`;
}

function star(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
}

/** A pin medal: tier-colored disc with a star, or a muted locked disc. */
function medal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  tier: PinTier | null,
  p: Palette,
) {
  ctx.save();
  if (tier) {
    const glow = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.7);
    glow.addColorStop(0, rgb(tier, 0.38));
    glow.addColorStop(1, rgb(tier, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(cx - r * 1.8, cy - r * 1.8, r * 3.6, r * 3.6);
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.35, rgb(tier));
    g.addColorStop(1, rgb(tier, 0.75));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    star(ctx, cx, cy + r * 0.02, r * 0.42);
    ctx.fill();
  } else {
    ctx.fillStyle = p.card;
    ctx.strokeStyle = p.cardLine;
    ctx.lineWidth = r * 0.05;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = p.muted;
    ctx.setLineDash([r * 0.12, r * 0.1]);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function ring(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  value: number | null,
  p: Palette,
  f: CardFonts,
  center?: { text: string; sub: string },
) {
  const lw = r * 0.14;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineWidth = lw;
  ctx.strokeStyle = p.ringTrack;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (value != null && value > 0) {
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, p.ring[0]);
    g.addColorStop(1, p.ring[1]);
    ctx.strokeStyle = g;
    ctx.beginPath();
    ctx.arc(
      cx,
      cy,
      r,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * Math.min(1, value),
    );
    ctx.stroke();
  }
  ctx.fillStyle = p.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const big = center?.text ?? (value == null ? "—" : `${Math.round(value * 100)}%`);
  ctx.font = `700 ${r * (big.length > 5 ? 0.48 : 0.62)}px ${f.display}`;
  ctx.fillText(fitText(ctx, big, r * 1.6), cx, cy + r * 0.18);
  ctx.fillStyle = p.muted;
  ctx.font = `500 ${r * 0.16}px ${f.body}`;
  ctx.fillText(center?.sub ?? "del mes", cx, cy + r * 0.45);
  ctx.restore();
}

function statCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  sub: string,
  dot: string,
  p: Palette,
  f: CardFonts,
) {
  ctx.save();
  panel(ctx, x, y, w, h, 34, p);
  const ix = x + 34;
  ctx.fillStyle = dot;
  ctx.beginPath();
  ctx.arc(ix + 9, y + 45, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "left";
  const small = h < 200;
  let size = Math.min(92, h * (h < 170 ? 0.3 : small ? 0.33 : 0.38));
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${small ? 24 : 27}px ${f.body}`;
  ctx.fillText(fitText(ctx, label.toUpperCase(), w - 100), ix + 30, y + 54);
  ctx.fillStyle = p.text;
  ctx.font = `700 ${size}px ${f.display}`;
  const vw = ctx.measureText(value).width;
  if (vw > w - 68) {
    size *= Math.max(0.6, (w - 68) / vw);
    ctx.font = `700 ${size}px ${f.display}`;
  }
  ctx.fillText(fitText(ctx, value, w - 68), ix, y + 66 + size * 0.86);
  ctx.fillStyle = p.muted;
  ctx.font = `500 ${small ? 23 : 27}px ${f.body}`;
  ctx.fillText(fitText(ctx, sub, w - 68), ix, y + h - (small ? 22 : 30));
  ctx.restore();
}

const hours = (min: number) =>
  min >= 60
    ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ""}`.trim()
    : `${min} min`;

export interface DrawOptions {
  format: CardFormat;
  resolution: CardResolution;
  style: CardStyle;
  fonts: CardFonts;
  /** "gym": only the gym summary (needs summary.gym) */
  kind?: CardKind;
  /** the user's own photo as background (cover-fitted) */
  photo?: HTMLImageElement | HTMLCanvasElement | ImageBitmap | null;
}

/** Background and header, the same on every card. Returns where the content starts. */
async function openCard(
  canvas: HTMLCanvasElement,
  o: DrawOptions,
  chip: string,
  tint: PinTier | null,
) {
  const H = FORMATS[o.format].height;
  const scale = RESOLUTIONS[o.resolution].width / W;
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const p = STYLES[o.style].palette;
  const f = o.fonts;
  const img = await loadLogo();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  // background: the user's photo, or the style's gradient with two soft glows and a faint grid
  if (o.photo) {
    const iw = "naturalWidth" in o.photo ? o.photo.naturalWidth : o.photo.width;
    const ih = "naturalHeight" in o.photo ? o.photo.naturalHeight : o.photo.height;
    const k = Math.max(W / iw, H / ih);
    ctx.drawImage(o.photo, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
    // keep the text readable on any photo
    const veil = ctx.createLinearGradient(0, 0, 0, H);
    if (o.style === "sand") {
      veil.addColorStop(0, "rgba(250,246,238,0.72)");
      veil.addColorStop(1, "rgba(250,246,238,0.6)");
    } else {
      const a = p.glass ? 0.18 : 0.45;
      veil.addColorStop(0, `rgba(0,0,0,${a + 0.12})`);
      veil.addColorStop(0.5, `rgba(0,0,0,${a})`);
      veil.addColorStop(1, `rgba(0,0,0,${a + 0.2})`);
    }
    ctx.fillStyle = veil;
    ctx.fillRect(0, 0, W, H);
  } else {
    const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
    bg.addColorStop(0, p.bg[0]);
    bg.addColorStop(0.55, p.bg[1]);
    bg.addColorStop(1, p.bg[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = (x: number, y: number, r: number, c: string) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    };
    glow(W * 0.92, H * 0.08, W * 0.75, p.glowA);
    glow(W * 0.05, H * 0.82, W * 0.8, p.glowB);
    if (p.glass) {
      // colour for the glass to bend: extra blobs behind the panels
      glow(W * 0.2, H * 0.36, W * 0.5, "rgba(255,170,80,0.55)");
      glow(W * 0.85, H * 0.6, W * 0.5, "rgba(60,230,200,0.5)");
    }
    if (tint) glow(W * 0.75, H * 0.33, W * 0.45, rgb(tint, 0.16));
    ctx.strokeStyle = p.grid;
    ctx.lineWidth = 1.5;
    for (let x = 90; x < W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 90; y < H; y += 90) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }
  ctxHeight = H;
  backdrop = p.glass ? blurredCopy(canvas) : null;

  const L = LAYOUT[o.format];
  const compact = o.format === "square";
  let y = L.top;

  // header: logo + app name, month chip on the right
  const logoSize = L.logo;
  if (img) {
    ctx.save();
    roundRect(ctx, PAD, y, logoSize, logoSize, logoSize * 0.28);
    ctx.clip();
    ctx.drawImage(img, PAD, y, logoSize, logoSize);
    ctx.restore();
  }
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = p.text;
  ctx.font = `600 ${compact ? 32 : 36}px ${f.display}`;
  ctx.fillText("Penguin Companion", PAD + logoSize + 22, y + logoSize / 2);
  ctx.font = `600 26px ${f.body}`;
  const cw = ctx.measureText(chip).width + 44;
  panel(ctx, W - PAD - cw, y + logoSize / 2 - 26, cw, 52, 26, p);
  ctx.fillStyle = p.muted;
  ctx.textAlign = "center";
  ctx.fillText(chip, W - PAD - cw / 2, y + logoSize / 2 + 1);
  ctx.textBaseline = "alphabetic";
  y += logoSize + L.afterHeader;

  return { ctx, p, f, H, L, compact, y };
}

export async function drawCard(
  canvas: HTMLCanvasElement,
  s: ShareSummary,
  o: DrawOptions,
) {
  const kind: CardKind = o.kind === "gym" && s.gym ? "gym" : "month";
  const card = await openCard(
    canvas,
    o,
    s.current ? `Día ${s.daysElapsed} de ${s.daysInMonth}` : "Mes cerrado",
    kind === "gym" ? (s.gym?.pin ?? null) : s.pin,
  );
  if (!card) return;
  const { ctx, p, f, H, L, compact } = card;
  let { y } = card;

  // title
  ctx.textAlign = "left";
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${compact ? 26 : 30}px ${f.body}`;
  ctx.fillText(kind === "gym" ? "MI MES EN EL GYM" : "MI PROGRESO MENSUAL", PAD, y);
  y += L.afterLabel;
  ctx.fillStyle = p.text;
  ctx.font = `700 ${L.title}px ${f.display}`;
  const title = s.monthLabel.charAt(0).toUpperCase() + s.monthLabel.slice(1);
  ctx.fillText(fitText(ctx, title, W - PAD * 2), PAD, y);
  y += L.afterTitle;

  // hero: progress ring and pin of the month
  const r = L.ring;
  const heroH = r * 2 + L.heroPad;
  const ringX = PAD + r + 10;
  const cy = y + heroH / 2;
  const g = kind === "gym" ? s.gym! : null;
  if (g)
    ring(ctx, ringX, cy, r, g.workouts / Math.max(1, g.monthTarget), p, f, {
      text: `${g.workouts}/${g.monthTarget}`,
      sub: "entrenos del mes",
    });
  else ring(ctx, ringX, cy, r, s.score, p, f);
  const heroPin = g ? g.pin : s.pin;
  const mx = W - PAD - Math.max(150, r);
  const mr = Math.round(r * 0.59);
  // medal, then its name and the next goal below it, clear of the disc
  const medalY = cy - mr * 0.45;
  medal(ctx, mx, medalY, mr, heroPin, p);
  const nameSize = Math.round(r * 0.23);
  const nameY = medalY + mr + nameSize * 1.25;
  ctx.textAlign = "center";
  ctx.fillStyle = p.text;
  ctx.font = `700 ${nameSize}px ${f.display}`;
  ctx.fillText(
    heroPin ? `Pin ${PIN_META[heroPin].name}` : "Sin pin aún",
    mx,
    nameY,
  );
  ctx.fillStyle = p.muted;
  ctx.font = `500 ${compact ? 23 : 26}px ${f.body}`;
  ctx.fillText(
    fitText(ctx, (g ? g.nextPin : s.nextPin) ?? "Pin máximo del mes", 400),
    mx,
    nameY + (compact ? 36 : 42),
  );
  y += heroH + L.afterHero;

  // stats: 2 x 2
  const gap = 24;
  const cw2 = (W - PAD * 2 - gap) / 2;
  const ch = L.card;
  const stats: [string, string, string, string][] = g
    ? [
        [
          "Entrenamientos",
          String(g.workouts),
          g.minutes ? hours(g.minutes) : "este mes",
          g.pin ? rgb(g.pin) : "#ff8a5c",
        ],
        ["Series", String(g.sets), `${g.reps.toLocaleString("es")} repeticiones`, "#46d39a"],
        [
          "Racha",
          String(g.weekStreak),
          g.weekStreak === 1 ? "semana seguida" : "semanas seguidas",
          "#f2c94c",
        ],
        ["Nivel", String(g.level), `${g.xpMonth} XP este mes`, p.ring[0]],
      ]
    : [
    [
      "Tareas",
      String(s.tasksDone),
      s.tasksDone === 1 ? "completada" : "completadas",
      s.pin ? rgb(s.pin) : p.ring[0],
    ],
    [
      "Entrenamientos",
      String(s.workouts),
      s.workoutMinutes ? hours(s.workoutMinutes) : "en el gym",
      s.gymPin ? rgb(s.gymPin) : "#ff8a5c",
    ],
    [
      "Trading",
      String(s.tradingDays),
      `${s.tradingDays === 1 ? "día tradeado" : "días tradeados"}${s.mental == null ? "" : ` · mental ${s.mental}%`}`,
      "#46d39a",
    ],
    [
      "Lectura",
      s.readingMinutes >= 60
        ? hours(s.readingMinutes)
        : `${s.readingMinutes} min`,
      "leyendo este mes",
      "#f2c94c",
    ],
  ];
  stats.forEach(([label, value, sub, dot], i) => {
    statCard(
      ctx,
      PAD + (i % 2) * (cw2 + gap),
      y + Math.floor(i / 2) * (ch + gap),
      cw2,
      ch,
      label,
      value,
      sub,
      dot,
      p,
      f,
    );
  });
  y += ch * 2 + gap + L.afterStats;

  // pins earned this month (not on the square: no room)
  if (L.pinRows > 0) {
    ctx.textAlign = "left";
    ctx.fillStyle = p.muted;
    ctx.font = `600 26px ${f.body}`;
    ctx.fillText(g ? "LO QUE MÁS ENTRENÉ" : "PINES DEL MES", PAD, y);
    y += 30;
    let x = PAD;
    const list: { label: string; tier: PinTier | null }[] | null = g
      ? g.topMuscles.length
        ? g.topMuscles.map((m) => ({ label: m, tier: null }))
        : null
      : s.pins.length
        ? s.pins
        : null;
    ctx.font = `600 28px ${f.body}`;
    if (!list) {
      ctx.fillStyle = p.muted;
      ctx.font = `500 28px ${f.body}`;
      ctx.fillText(
        g ? "Registra entrenamientos para verlos aquí." : "Todavía ninguno: este mes empieza de cero.",
        PAD,
        y + 44,
      );
      y += 80;
    } else {
      let row = 0;
      for (const pin of list) {
        const text = pin.tier ? `${pin.label} · ${PIN_META[pin.tier].name}` : pin.label;
        const tone = pin.tier ? rgb(pin.tier) : "#46d39a";
        const w = ctx.measureText(text).width + 84;
        if (x + w > W - PAD) {
          if (row + 1 >= L.pinRows) break;
          row++;
          x = PAD;
        }
        const py = y + row * 80;
        panel(ctx, x, py, w, 64, 32, p);
        if (!p.glass) {
          roundRect(ctx, x, py, w, 64, 32);
          ctx.strokeStyle = pin.tier ? rgb(pin.tier, 0.75) : "rgba(70,211,154,0.6)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = tone;
        ctx.beginPath();
        ctx.arc(x + 34, py + 32, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = p.text;
        ctx.textBaseline = "middle";
        ctx.fillText(text, x + 56, py + 33);
        ctx.textBaseline = "alphabetic";
        x += w + 16;
      }
      y += (row + 1) * 80;
    }
  }

  closeCard(ctx, p, f, H - L.footer, s.name || (g ? "Mi mes en el gym" : "Mi mes en Penguin Companion"), "Datos reales del mes");
}

/** Footer, pinned to the bottom. */
function closeCard(ctx: CanvasRenderingContext2D, p: Palette, f: CardFonts, y: number, left: string, right: string) {
  ctx.textAlign = "left";
  ctx.fillStyle = p.text;
  ctx.font = `600 30px ${f.display}`;
  ctx.fillText(fitText(ctx, left, W - PAD * 2 - 260), PAD, y);
  ctx.textAlign = "right";
  ctx.fillStyle = p.muted;
  ctx.font = `500 26px ${f.body}`;
  ctx.fillText(right, W - PAD, y);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  backdrop = null;
}

/** One workout: its numbers and as many exercises as fit. */
export async function drawWorkoutCard(canvas: HTMLCanvasElement, s: WorkoutShare, o: DrawOptions) {
  const card = await openCard(canvas, o, s.date, null);
  if (!card) return;
  const { ctx, p, f, H, L, compact } = card;
  let { y } = card;

  // title: one line, a bit smaller if needed, or two lines
  const max = W - PAD * 2;
  let size = L.title;
  ctx.font = `700 ${size}px ${f.display}`;
  const wide = ctx.measureText(s.title).width;
  let lines = [s.title];
  if (wide > max / 0.7) {
    size *= 0.7;
    ctx.font = `700 ${size}px ${f.display}`;
    const words = s.title.split(" ");
    let first = words.shift() ?? "";
    while (words.length && ctx.measureText(`${first} ${words[0]}`).width <= max) first += ` ${words.shift()}`;
    lines = [first, words.join(" ")].filter(Boolean);
  } else if (wide > max) size *= max / wide;

  // a short workout on a tall card: bigger cards and rows, and the block a little lower
  const minRow = compact ? 56 : 68;
  const pad = compact ? 10 : 18;
  const bottom = H - L.footer - (compact ? 56 : 70);
  const statRows = Math.ceil(s.stats.length / 2);
  const roomy = o.format === "story" && s.exercises.length <= 5;
  const cardH = roomy ? L.card : Math.min(L.card, 220);
  const maxRow = compact ? 66 : roomy ? 112 : 96;
  const used = L.afterLabel + size * 1.1 * (lines.length - 1) + (compact ? 78 : 110) + statRows * (cardH + 24) + s.exercises.length * maxRow + pad * 2;
  y += Math.min(220, Math.max(0, bottom - y - used) * 0.4);

  ctx.textAlign = "left";
  ctx.fillStyle = p.muted;
  ctx.font = `600 ${compact ? 26 : 30}px ${f.body}`;
  ctx.fillText("MI ENTRENAMIENTO", PAD, y);
  y += L.afterLabel;
  ctx.fillStyle = p.text;
  ctx.font = `700 ${size}px ${f.display}`;
  lines.forEach((line, i) => {
    if (i) y += size * 1.1;
    ctx.fillText(fitText(ctx, line, max), PAD, y);
  });
  if (s.muscles && s.muscles !== s.title) {
    y += compact ? 44 : 56;
    ctx.fillStyle = p.muted;
    ctx.font = `500 ${compact ? 27 : 32}px ${f.body}`;
    ctx.fillText(fitText(ctx, s.muscles, max), PAD, y);
  }
  y += compact ? 34 : 54;

  const gap = 24;
  const half = (W - PAD * 2 - gap) / 2;
  const dots = [p.ring[0], "#46d39a", "#f2c94c", "#ff8a5c"];
  s.stats.forEach((st, i) => {
    // an odd last one takes the whole row
    const w = i === s.stats.length - 1 && i % 2 === 0 ? half * 2 + gap : half;
    statCard(ctx, PAD + (i % 2) * (half + gap), y + Math.floor(i / 2) * (cardH + gap), w, cardH, st.label, st.value, st.sub, dots[i], p, f);
  });
  y += statRows * (cardH + gap);

  // exercises: one glass panel, a row each
  const fits = Math.max(0, Math.floor((bottom - y - pad * 2) / minRow));
  if (s.exercises.length && fits > 0) {
    const all = s.exercises.length <= fits;
    const shown = all ? s.exercises : s.exercises.slice(0, Math.max(1, fits - 1));
    const rows = all ? shown.length : Math.min(fits, shown.length + 1);
    const rowH = Math.min(maxRow, (bottom - y - pad * 2) / rows);
    panel(ctx, PAD, y, W - PAD * 2, rows * rowH + pad * 2, 34, p);
    const text = compact ? 27 : 32;
    ctx.textBaseline = "middle";
    for (let i = 0; i < rows; i++) {
      const cy = y + pad + rowH * (i + 0.5);
      if (i > 0) {
        ctx.strokeStyle = p.cardLine;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(PAD + 34, cy - rowH / 2);
        ctx.lineTo(W - PAD - 34, cy - rowH / 2);
        ctx.stroke();
      }
      const e = shown[i];
      ctx.textAlign = "left";
      if (!e) {
        const left = s.exercises.length - shown.length;
        ctx.fillStyle = p.muted;
        ctx.font = `500 ${text - 3}px ${f.body}`;
        ctx.fillText(`y ${left} ${left === 1 ? "ejercicio" : "ejercicios"} más`, PAD + 34, cy);
        continue;
      }
      ctx.font = `500 ${text - 2}px ${f.body}`;
      const detail = fitText(ctx, e.detail, 430);
      const dw = ctx.measureText(detail).width;
      ctx.fillStyle = p.muted;
      ctx.textAlign = "right";
      ctx.fillText(detail, W - PAD - 34, cy);
      ctx.textAlign = "left";
      ctx.fillStyle = p.text;
      ctx.font = `600 ${text}px ${f.body}`;
      ctx.fillText(fitText(ctx, e.name, W - PAD * 2 - 68 - dw - 28), PAD + 34, cy);
    }
    ctx.textBaseline = "alphabetic";
  }

  closeCard(ctx, p, f, H - L.footer, s.name || "Gym Zone", "Penguin Companion · Gym Zone");
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: CardFileType,
): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo crear la imagen"))),
      `image/${type}`,
      0.93,
    ),
  );
}
