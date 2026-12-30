import * as T from "three";
import type { CardStyle } from "./membership";

export interface CardFace {
  name: string;
  since: string;
  fonts: { display: string; body: string };
}
export interface CardScene {
  set: (style: CardStyle, face: CardFace) => void;
  setActive: (on: boolean) => void;
  dispose: () => void;
}

const W = 8.56;
const H = 5.4;
const R = 0.42;
const DEPTH = 0.09;
const BEVEL = 0.035;
const PX = 1712;
const PY = 1080;

type Layer = "map" | "bump" | "rough";

/** One face, drawn three times: its colours, its relief and how matte each part is. */
function drawFace(img: HTMLImageElement, dark: boolean, layer: Layer, back: boolean, face: CardFace) {
  const c = document.createElement("canvas");
  c.width = PX;
  c.height = PY;
  const x = c.getContext("2d")!;
  const ink = layer === "map" ? (dark ? "#f2f5fa" : "#20252f") : layer === "bump" ? "#000" : "#8c8c8c";
  x.fillStyle = layer === "map" ? (dark ? "#2b2f38" : "#dfe4ec") : layer === "bump" ? "#fff" : "#1c1c1c";
  x.fillRect(0, 0, PX, PY);

  // the blocks of an igloo, engraved
  x.strokeStyle = layer === "map" ? (dark ? "rgba(255,255,255,.13)" : "rgba(20,28,45,.14)") : layer === "bump" ? "#9a9a9a" : "#5a5a5a";
  x.lineWidth = 3.4;
  const cx = back ? PX / 2 : 1307;
  const cy = 1133;
  const step = 110;
  for (let r = 173, row = 0; r < (back ? 430 : 575); r += step, row++) {
    x.beginPath();
    x.arc(cx, cy, r, Math.PI, 0);
    x.stroke();
    const n = Math.round(r / 41);
    for (let i = 0; i <= n; i++) {
      const a = Math.PI + ((i + (row % 2) / 2) / n) * Math.PI;
      if (a > Math.PI * 2) continue;
      x.beginPath();
      x.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      x.lineTo(cx + Math.cos(a) * (r + step), cy + Math.sin(a) * (r + step));
      x.stroke();
    }
  }

  x.fillStyle = ink;
  x.textBaseline = "alphabetic";
  const text = (t: string, px: number, py: number, weight: number, size: number, family: string, max = PX) => {
    x.font = `${weight} ${size}px ${family}`;
    let s = t;
    while (s.length > 1 && x.measureText(s).width > max) s = s.slice(0, -1);
    x.fillText(s === t ? t : `${s.trimEnd()}…`, px, py);
  };
  // only the big letters are in relief: on small ones it would eat their shape
  const small = layer !== "bump";
  if (back) {
    x.textAlign = "center";
    text("Iglu Member", PX / 2, 400, 700, 150, face.fonts.display);
    x.globalAlpha = 0.75;
    if (small) text("Tu disciplina, en un solo panel", PX / 2, 480, 500, 46, face.fonts.body);
  } else {
    const hw = 693;
    const hh = (hw * img.height) / img.width;
    x.save();
    if (layer === "map") {
      x.shadowColor = "rgba(0,0,0,.45)";
      x.shadowBlur = 30;
      x.shadowOffsetY = 10;
    }
    x.drawImage(img, 933, PY - hh + 4, hw, hh);
    x.restore();
    if (small) text("Penguin Companion", 113, 167, 600, 52, face.fonts.display);
    text("Iglu", 107, 533, 700, 141, face.fonts.display);
    text("Member", 107, 673, 700, 141, face.fonts.display);
    if (small) text(face.name.toUpperCase(), 113, 947, 500, 49, face.fonts.body, 700);
    x.globalAlpha = 0.75;
    if (small) text(face.since, 115, 885, 500, 31, face.fonts.body);
  }
  const t = new T.CanvasTexture(c);
  t.anisotropy = 8;
  if (layer === "map") t.colorSpace = T.SRGBColorSpace;
  // the faces are in centimetres
  t.repeat.set(1 / W, 1 / H);
  t.offset.set(0.5, 0.5);
  return t;
}

/** What the chrome reflects: a dark studio with a few light panels. */
function studio(r: T.WebGLRenderer, dark: boolean) {
  const s = new T.Scene();
  s.background = new T.Color(dark ? "#0a0c11" : "#1b2029");
  const made: { dispose: () => void }[] = [];
  const panel = (w: number, h: number, px: number, py: number, pz: number, color: string, power: number) => {
    const g = new T.PlaneGeometry(w, h);
    const m = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide });
    made.push(g, m);
    const p = new T.Mesh(g, m);
    p.position.set(px, py, pz);
    p.lookAt(0, 0, 0);
    s.add(p);
  };
  panel(14, 4, 0, 9, 5, "#ffffff", 9);
  panel(3, 16, -11, 1, 6, "#dfe9ff", 7);
  panel(2, 14, 10, 2, 5, "#ffffff", 6);
  panel(20, 2.2, 0, -8, 7, "#7fa6ff", 2.6);
  panel(9, 6, -3, 3, 13, "#ffffff", 2.4);
  panel(6, 1.4, 6, -2, 12, "#ffffff", 4);
  panel(30, 30, 0, 0, -16, "#26324a", 1);
  const g = new T.PMREMGenerator(r);
  const target = g.fromScene(s, 0.012);
  g.dispose();
  made.forEach((m) => m.dispose());
  return target;
}

function outline() {
  const s = new T.Shape();
  const w = W / 2;
  const h = H / 2;
  s.moveTo(-w + R, -h);
  s.lineTo(w - R, -h);
  s.absarc(w - R, -h + R, R, -Math.PI / 2, 0);
  s.lineTo(w, h - R);
  s.absarc(w - R, h - R, R, 0, Math.PI / 2);
  s.lineTo(-w + R, h);
  s.absarc(-w + R, h - R, R, Math.PI / 2, Math.PI);
  s.lineTo(-w, -h + R);
  s.absarc(-w + R, -h + R, R, Math.PI, Math.PI * 1.5);
  return s;
}

/** The card in 3D. It turns with the finger or the mouse and sways a little on its own; it only draws while in sight. */
export async function createCardScene(canvas: HTMLCanvasElement, style: CardStyle, face: CardFace, calm: boolean): Promise<CardScene> {
  const img = new Image();
  img.src = "/iglu/head.webp";
  // a typeface that does not load is no reason to go without the card
  const font = (f: string) => document.fonts.load(f).catch(() => []);
  await Promise.all([img.decode(), font(`700 40px ${face.fonts.display}`), font(`500 40px ${face.fonts.body}`)]);

  const r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  r.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(30, 1.6, 0.1, 100);
  const card = new T.Group();
  scene.add(card);

  const shape = outline();
  const body = new T.ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelSize: BEVEL, bevelThickness: BEVEL, bevelSegments: 5, curveSegments: 32 });
  const flat = new T.ShapeGeometry(shape, 32);
  const edge = new T.MeshStandardMaterial({ metalness: 1, roughness: 0.13 });
  const front = new T.MeshPhysicalMaterial({ bumpScale: 0.55, roughness: 1.25, metalness: 0.96, clearcoat: 0.6, clearcoatRoughness: 0.06, envMapIntensity: 1.15 });
  const back = front.clone();
  card.add(new T.Mesh(body, edge));
  const a = new T.Mesh(flat, front);
  a.position.z = DEPTH + BEVEL + 0.002;
  const b = new T.Mesh(flat, back);
  b.position.z = -BEVEL - 0.002;
  b.rotation.y = Math.PI;
  card.add(a, b);

  let env: T.WebGLRenderTarget | null = null;
  const clear = (m: T.MeshPhysicalMaterial) => [m.map, m.bumpMap, m.roughnessMap].forEach((t) => t?.dispose());
  const paint = (s: CardStyle, f: CardFace) => {
    const dark = s === "black";
    env?.dispose();
    env = studio(r, dark);
    scene.environment = env.texture;
    edge.color.set(dark ? "#717a89" : "#ffffff");
    for (const [m, isBack] of [
      [front, false],
      [back, true],
    ] as const) {
      clear(m);
      m.map = drawFace(img, dark, "map", isBack, f);
      m.bumpMap = drawFace(img, dark, "bump", isBack, f);
      m.roughnessMap = drawFace(img, dark, "rough", isBack, f);
      m.needsUpdate = true;
    }
  };
  paint(style, face);

  let rx = -0.16;
  let ry = -0.42;
  let vy = 0;
  let vx = 0;
  let held: { id: number; x: number; y: number } | null = null;
  let active = false;
  let frame = 0;
  let last = 0;
  const draw = (t: number) => {
    const sway = calm || held ? 0 : 1;
    card.rotation.set(rx + Math.sin(t / 2100) * 0.045 * sway, ry + Math.sin(t / 1700) * 0.13 * sway, 0.05);
    r.render(scene, cam);
  };
  const loop = (t: number) => {
    if (!active) return;
    frame = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
    last = t;
    if (!held) {
      ry += vy * dt;
      rx += vx * dt;
      vy *= Math.exp(-dt * 2.4);
      vx *= Math.exp(-dt * 2.4);
      // it always settles on the nearest face
      const side = Math.round((ry + 0.42) / Math.PI) * Math.PI - 0.42;
      if (Math.abs(vy) < 1.2) ry += (side - ry) * Math.min(1, dt * 2.6);
      rx += (-0.16 - rx) * Math.min(1, dt * 2);
    }
    draw(t);
  };

  const size = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.position.set(0, 0, Math.max(13.4, 21.4 / cam.aspect));
    cam.updateProjectionMatrix();
    draw(last);
  };
  const ro = new ResizeObserver(size);
  ro.observe(canvas);

  const down = (e: PointerEvent) => {
    held = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    vx = vy = 0;
  };
  const move = (e: PointerEvent) => {
    if (held?.id !== e.pointerId) return;
    const dx = (e.clientX - held.x) * 0.011;
    const dy = (e.clientY - held.y) * 0.008;
    held.x = e.clientX;
    held.y = e.clientY;
    ry += dx;
    rx = Math.min(0.7, Math.max(-0.9, rx + dy));
    vy = vy * 0.6 + dx * 24;
    vx = vx * 0.6 + dy * 24;
  };
  const up = (e: PointerEvent) => {
    if (held?.id === e.pointerId) held = null;
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  return {
    set: paint,
    setActive: (on) => {
      if (on === active) return;
      active = on;
      cancelAnimationFrame(frame);
      if (on) frame = requestAnimationFrame(loop);
    },
    dispose: () => {
      active = false;
      cancelAnimationFrame(frame);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      clear(front);
      clear(back);
      [front, back, edge, body, flat].forEach((d) => d.dispose());
      env?.dispose();
      r.dispose();
      r.forceContextLoss();
    },
  };
}
