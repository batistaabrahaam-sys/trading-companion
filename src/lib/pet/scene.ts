import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { PetLevel, PetMood } from "./life";

/** Browser only: load this module with a dynamic import (three.js must stay out of the server bundle). */

export interface PetLook {
  mood: PetMood;
  level: PetLevel;
  /** orange beak and feet instead of grey */
  orange: boolean;
}
export interface PetScene {
  setLook: (look: PetLook) => void;
  /** false stops drawing (off screen or hidden tab) */
  setActive: (on: boolean) => void;
  setCalm: (reduceMotion: boolean) => void;
  /** reaction to a tap or to food */
  cheer: () => void;
  dispose: () => void;
}

type Vec = [number, number, number];
interface Header {
  scale: number;
  parts: { name: string; vertices: number; indices: number }[];
}
interface Anchors {
  eye: { at: Vec; n: Vec };
  beak: Vec;
  neck: number;
  shoulder: Vec;
  arm: number;
}
interface Model extends Anchors {
  geo: Record<string, THREE.BufferGeometry>;
}

const files = new Map<string, Promise<Model>>();
/** Files written by scripts/build-pet.mjs. Geometry is shared by every view and lives for the whole visit. */
function load(name: string): Promise<Model> {
  let p = files.get(name);
  if (!p) {
    p = fetch(`/models/pet/${name}.bin`)
      .then((r) => {
        if (!r.ok) throw new Error(`pet model ${name}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then((buf) => {
        const size = new DataView(buf).getUint32(0, true);
        const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, size))) as Header & Anchors;
        let at = 4 + size;
        const next = (bytes: number) => {
          const from = at;
          at += Math.ceil(bytes / 4) * 4;
          return from;
        };
        const geo: Model["geo"] = {};
        for (const { name: part, vertices: n, indices } of head.parts) {
          const g = new THREE.BufferGeometry();
          g.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(new Int16Array(buf, next(n * 6), n * 3), (v) => v * head.scale), 3));
          g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(buf, next(n * 3), n * 3), 3, true));
          g.setAttribute("ao", new THREE.BufferAttribute(new Uint8Array(buf, next(n), n), 1, true));
          g.setAttribute("mk", new THREE.BufferAttribute(new Int8Array(buf, next(n), n), 1, true));
          g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, next(indices * 2), indices), 1));
          geo[part] = g;
        }
        return { ...head, geo };
      })
      .catch((e) => {
        files.delete(name); // let the next attempt retry
        throw e;
      });
    files.set(name, p);
  }
  return p;
}

const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

interface Shared {
  head: { value: THREE.Vector3 };
  neck: { value: number };
  pale: { value: number };
}
/** Smooth cartoon skin: black and white by baked mask, grooves darkened by baked occlusion. `bend` turns the head. */
function skin(dark: string, u: Shared, o: { bend?: boolean; pale?: number; rough?: number; coat?: number } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: o.rough ?? 0.5, clearcoat: o.coat ?? 0.25, clearcoatRoughness: 0.35 });
  const tint = { value: new THREE.Color(dark) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cD: tint, cL: { value: new THREE.Color("#f1f2f5") }, uPale: u.pale, uHead: u.head, uNeck: u.neck });
    s.vertexShader = s.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute float ao; attribute float mk; varying float vA; varying float vK; uniform vec3 uHead; uniform float uNeck;
vec3 turn(vec3 p, float w){ vec3 a = uHead * w; float s = sin(a.z), c = cos(a.z); p.xy = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
 s = sin(a.y); c = cos(a.y); p.xz = vec2(c*p.x + s*p.z, c*p.z - s*p.x); s = sin(a.x); c = cos(a.x); p.yz = vec2(c*p.y - s*p.z, s*p.y + c*p.z); return p; }`,
      )
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>\n${o.bend ? "float hw = smoothstep(uNeck - .08, uNeck + .14, position.y); objectNormal = turn(objectNormal, hw);" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvA = ao; vK = mk;\n${o.bend ? "vec3 pv = vec3(0., uNeck, 0.); transformed = turn(transformed - pv, hw) + pv;" : ""}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vA; varying float vK; uniform vec3 cD, cL; uniform float uPale;")
      .replace(
        "#include <color_fragment>",
        `float e = max(fwidth(vK), .0006); float w = smoothstep(-e, e, vK);
 vec3 L = cL * mix(vec3(.13,.15,.21), vec3(1.), smoothstep(.12, 1., vA)); vec3 K = cD * mix(.08, 1.15, vA * vA);
 vec3 ill = mix(vec3(.30,.33,.38), vec3(.62,.66,.70), w) * mix(.6, 1., vA);
 diffuseColor.rgb = mix(mix(K, L, w), ill, uPale * ${(o.pale ?? 1).toFixed(2)});`,
      )
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor * .8, roughnessFactor * 1.25, w);");
  };
  m.customProgramCacheKey = () => `pet-${!!o.bend}-${o.pale ?? 1}`;
  return { m, tint };
}

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(0,0,0,.8)");
  r.addColorStop(0.42, "rgba(0,0,0,.4)");
  r.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = r;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const STRONG: PetLevel[] = ["fit", "strong", "elite"];
const GREY = "#3b3e46";
const ORANGE = "#f08a1c";

export async function createPetScene(canvas: HTMLCanvasElement, first: PetLook, opts: { calm: boolean; lowPower: boolean }): Promise<PetScene> {
  const [common, start] = await Promise.all([load("common"), load(first.level)]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1 : 2));

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.05);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.3;
  room.dispose();
  pmrem.dispose();
  const light = (color: string, power: number, x: number, y: number, z: number) => {
    const l = new THREE.DirectionalLight(color, power);
    l.position.set(x, y, z);
    scene.add(l);
  };
  light("#fff6ea", 2.9, 3.3, 5.2, 2.7);
  light("#a9c4ff", 4.2, -4, 2.6, -3.2); // rims: separate the black back from a dark card
  light("#d5e2ff", 3.2, 4, 2.4, -3.6);
  light("#c8d6ff", 0.45, -3, 1, 3);

  const u: Shared = { head: { value: new THREE.Vector3() }, neck: { value: start.neck }, pale: { value: 0 } };
  const bodySkin = skin("#1c1f27", u, { bend: true });
  const armSkin = skin("#1c1f27", u);
  const horn = skin(GREY, u, { rough: 0.4, coat: 0.45, pale: 0.5 });
  const ink = new THREE.MeshPhysicalMaterial({ color: "#07080b", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 });
  const glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  const lidMat = new THREE.MeshPhysicalMaterial({ color: "#d9dce1", roughness: 0.6 });
  const browMat = new THREE.MeshPhysicalMaterial({ color: "#0b0c10", roughness: 0.5 });
  const steel = new THREE.MeshPhysicalMaterial({ color: "#8a909c", roughness: 0.3 });
  const tube = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.2 });
  const ball = new THREE.SphereGeometry(1, 32, 24);
  const half = new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  const stem = new THREE.CylinderGeometry(0.014, 0.014, 0.2, 16);
  const own: THREE.BufferGeometry[] = [ball, half, stem];

  const stage = new THREE.Group();
  const root = new THREE.Group(); // hops
  const pose = new THREE.Group(); // leans, sits
  scene.add(stage);
  stage.add(root);
  root.add(pose);
  const torso = new THREE.Mesh(start.geo.torso, bodySkin.m);
  torso.frustumCulled = false; // the head moves in the shader
  pose.add(torso);

  const head = new THREE.Group();
  const face = new THREE.Group();
  head.add(face);
  pose.add(head);
  const beak = new THREE.Group();
  const beakLow = new THREE.Mesh(common.geo.beakLow, horn.m);
  beak.add(new THREE.Mesh(common.geo.beakTop, horn.m), beakLow);
  const thermometer = new THREE.Group();
  const stemMesh = new THREE.Mesh(stem, tube);
  stemMesh.position.y = 0.1;
  const tip = new THREE.Mesh(ball, steel);
  tip.scale.setScalar(0.021);
  tip.position.y = 0.205;
  thermometer.add(stemMesh, tip);
  thermometer.rotation.set(0.9, 0, -0.8);
  face.add(beak, thermometer);

  const line = (pts: THREE.Vector3[], r: number, m: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 20, r, 10);
    own.push(g);
    const o = new THREE.Group();
    o.add(new THREE.Mesh(g, m));
    for (const k of [0, 1]) {
      const cap = new THREE.Mesh(ball, m);
      cap.position.copy(curve.getPoint(k));
      cap.scale.setScalar(r);
      o.add(cap);
    }
    return o;
  };
  const eyes = [1, -1].map((side) => {
    const g = new THREE.Group();
    const open = new THREE.Group();
    const one = (m: THREE.Material, p: Vec, s: Vec) => {
      const o = new THREE.Mesh(ball, m);
      o.position.set(...p);
      o.scale.set(...s);
      open.add(o);
      return o;
    };
    one(ink, [0, 0, 0], [0.062, 0.082, 0.026]);
    const big = one(glint, [0.02, 0.031, 0.0215], [0.0175, 0.02, 0.006]);
    one(glint, [-0.02, -0.03, 0.022], [0.0085, 0.0095, 0.004]);
    const lid = new THREE.Mesh(half, lidMat);
    lid.scale.set(0.074, 0.094, 0.05);
    const shut = line([-1, -0.5, 0, 0.5, 1].map((k) => new THREE.Vector3(k * 0.062, -0.022 + k * k * 0.024, 0.012 - k * k * 0.012)), 0.0105, ink);
    const brow = line([-1, 0, 1].map((k) => new THREE.Vector3(k * 0.075, (1 - k * k) * 0.018, 0.022 - k * k * 0.012)), 0.0185, browMat);
    g.add(open, lid, shut, brow);
    face.add(g);
    return { g, open, big, lid, shut, brow, side };
  });

  const arms = [1, -1].map((side) => {
    const flip = new THREE.Group();
    flip.scale.x = side; // mirrored: three.js flips the winding for negative scales
    const shoulder = new THREE.Group();
    const elbow = new THREE.Group();
    const upper = new THREE.Mesh(start.geo.upper, armSkin.m);
    const fore = new THREE.Mesh(start.geo.fore, armSkin.m);
    elbow.position.y = -0.3;
    elbow.add(fore);
    shoulder.add(upper, elbow);
    flip.add(shoulder);
    pose.add(flip);
    return { side, shoulder, elbow, upper, fore };
  });
  const feet = [1, -1].map((side) => {
    const f = new THREE.Mesh(common.geo.foot, horn.m);
    root.add(f);
    return { f, side };
  });
  const shadowMap = shadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false });
  const shadowGeo = new THREE.PlaneGeometry(2, 1.6);
  own.push(shadowGeo);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.002, 0.08);
  stage.add(shadow);

  const camera = new THREE.PerspectiveCamera(23, 1, 0.1, 40);
  let look = first;
  let size = 1;
  let calm = opts.calm;
  let active = true;
  let gone = false;
  let raf = 0;
  let last = 0;
  let time = 0;
  let dirty = true;
  let cheerAt = -10;
  let blinkAt = 2;
  let turn = 0;
  let spin = 0;
  let dragging = false;
  const aim = { x: 0, y: 0 };
  const gaze = { x: 0, y: 0 };
  // eased towards the mood, so a change of state is never a jump
  const now = { droop: 0, brow: 0, lid: 0, pale: 0, sit: 0, lively: 1, out: 0.42, bend: 0.1, fwd: 0, smile: 0.5 };
  const goal = (): typeof now => {
    const strong = STRONG.includes(look.level);
    const rest = { sit: 0, pale: 0, out: strong ? 0.5 : 0.36, bend: strong ? 0.42 : 0.1, fwd: strong ? 0.1 : 0 };
    if (look.mood === "sick") return { droop: 0.24, brow: -0.8, lid: 1, pale: 0.62, sit: 1, lively: 0.12, out: 0.32, bend: 0.3, fwd: -0.2, smile: 0.2 };
    if (look.mood === "sad") return { ...rest, droop: 0.3, brow: -1, lid: 0.42, lively: 0.2, out: strong ? 0.34 : 0.12, bend: strong ? 0.15 : 0, fwd: 0.1, smile: 0 };
    if (look.mood === "calm") return { ...rest, droop: 0.03, brow: strong ? 0.4 : -0.05, lid: 0.04, lively: 0.55, smile: 0.35 };
    return { ...rest, droop: -0.03, brow: strong ? 0.85 : -0.1, lid: 0, lively: 1, smile: 0.75 };
  };

  const fit = (m: Model, level: PetLevel) => {
    torso.geometry = m.geo.torso;
    u.neck.value = m.neck;
    head.position.y = m.neck;
    face.position.y = -m.neck;
    beak.position.set(m.beak[0], m.beak[1], m.beak[2] - 0.015);
    thermometer.position.set(m.beak[0] + 0.03, m.beak[1] - 0.05, m.beak[2] + 0.08);
    const n = new THREE.Vector3(...m.eye.n).lerp(new THREE.Vector3(0, 0, 1), 0.35).normalize();
    for (const e of eyes) {
      e.g.position.set(m.eye.at[0] * e.side, m.eye.at[1], m.eye.at[2]);
      e.g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(n.x * e.side, n.y, n.z));
    }
    for (const a of arms) {
      a.shoulder.position.set(...m.shoulder);
      a.shoulder.scale.setScalar(m.arm);
      a.upper.geometry = m.geo.upper;
      a.fore.geometry = m.geo.fore;
    }
    size = level === "chick" ? 0.82 : 1;
  };
  const paint = () => {
    horn.tint.value.set(look.orange ? ORANGE : GREY);
    dirty = true;
  };
  let shown: PetLevel = first.level;
  fit(start, first.level);
  paint();
  Object.assign(now, goal());

  const place = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = 2 * Math.tan(THREE.MathUtils.degToRad(11.5));
    const d = Math.max(2.2 / t, 2.1 / (t * camera.aspect));
    camera.position.set(0, 0.95 + d * 0.07, d);
    camera.lookAt(0, 0.93, 0);
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const observer = new ResizeObserver(place);
  observer.observe(canvas);
  place();

  const draw = (dt: number) => {
    const g = goal();
    const k = 1 - Math.exp(-dt * 3.2);
    for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] = lerp(now[key], g[key], k);
    const live = calm ? 0 : now.lively;
    const since = time - cheerAt;
    const strong = STRONG.includes(shown);
    const lasts = strong ? 2.2 : 1.5;
    const cheer = look.mood === "sick" ? 0 : clamp(Math.min(since / 0.22, (lasts - since) / 0.35), 0, 1);
    const hop = cheer && !strong && look.mood !== "sad" ? Math.abs(Math.sin(since * 7.5)) * cheer * 0.14 : 0;
    const breath = Math.sin(time * (1.5 + live * 0.8));
    const sway = Math.sin(time * 0.9) * live;
    gaze.x = lerp(gaze.x, aim.x * (0.35 + live) + Math.sin(time * 0.37) * 0.2 * live, k);
    gaze.y = lerp(gaze.y, aim.y * (0.35 + live) * 0.5 + Math.sin(time * 0.53) * 0.04 * live, k);

    stage.rotation.y = -0.3 + turn;
    stage.scale.setScalar(size);
    root.position.y = hop;
    pose.position.set(0, now.sit * -0.09, now.sit * -0.05);
    pose.rotation.set(now.sit * -0.12 + now.droop * 0.12, 0, sway * 0.03 * (1 - now.sit));
    pose.scale.set(1 + breath * 0.006, 1 + breath * 0.004, 1 + breath * 0.012);
    u.pale.value = now.pale;
    u.head.value.set(now.droop - gaze.y - cheer * 0.08, 0.1 + gaze.x * (1 - now.sit * 0.7), sway * 0.05 + now.sit * 0.16);
    head.rotation.set(u.head.value.x, u.head.value.y, u.head.value.z);
    feet.forEach(({ f, side }) => {
      f.position.set(lerp(0.18, 0.19, now.sit) * side, now.sit * 0.1 + Math.max(0, sway * side) * 0.014 * (1 - now.sit), lerp(0.05, 0.36, now.sit));
      f.rotation.set(now.sit * -1.15 + hop * 1.6, lerp(0.32, 0.25, now.sit) * side, 0);
    });

    // a strong penguin flexes, a smaller one flaps
    const pump = strong ? Math.sin(since * 5.5) * 0.1 * cheer : 0;
    for (const a of arms) {
      const out = lerp(now.out + live * (0.03 + Math.max(0, Math.sin(time * 1.1)) * 0.05), strong ? 1.62 + pump : 1.15 + Math.sin(since * 24) * 0.4, cheer);
      const bend = lerp(now.bend + breath * 0.02 * live, strong ? 1.78 + pump * 1.6 : 0.1, cheer);
      a.shoulder.rotation.set(now.fwd * (1 - cheer), 0, out);
      a.elbow.rotation.z = bend;
    }

    if (time > blinkAt + 0.16) blinkAt = time + 1.8 + Math.random() * 3.5;
    const blink = time > blinkAt && !calm ? Math.sin(((time - blinkAt) / 0.16) * Math.PI) : 0;
    const asleep = now.sit > 0.5;
    const lid = Math.max(now.lid, blink);
    for (const e of eyes) {
      e.open.visible = !asleep;
      e.shut.visible = asleep;
      e.lid.visible = !asleep && lid > 0.06;
      e.lid.rotation.set(lerp(-1, 0.75, lid), 0, now.brow * 0.38 * e.side);
      e.big.visible = lid < 0.2;
      e.brow.position.y = 0.115 + cheer * 0.012;
      e.brow.rotation.z = (now.brow - 0.25) * 0.46 * e.side;
    }
    beakLow.rotation.x = now.smile * 0.35 + cheer * 0.18;
    thermometer.visible = now.sit > 0.5;
    shadow.scale.setScalar(1 - hop * 0.6);
    shadowMat.opacity = 1 - hop * 2.2;
    renderer.render(scene, camera);
  };

  const frame = (t: number) => {
    raf = requestAnimationFrame(frame);
    if ((opts.lowPower || look.mood === "sick") && t - last < 40) return;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (calm && !dirty && time - cheerAt > 2.4 && !dragging && Math.abs(spin) < 0.05 && Math.abs(turn) < 0.01) return;
    dirty = false;
    time += dt;
    if (!dragging) {
      turn += spin * dt;
      spin *= Math.exp(-3 * dt);
      if (Math.abs(spin) < 0.05) turn *= Math.exp(-0.9 * dt); // turns back to face you
    }
    draw(calm ? 1 : dt);
  };
  const run = () => {
    cancelAnimationFrame(raf);
    if (!active || gone) return;
    last = performance.now();
    dirty = true;
    raf = requestAnimationFrame(frame);
  };

  let sx = 0;
  let px = 0;
  let pt = 0;
  const cheer = () => {
    cheerAt = time;
    dirty = true;
  };
  const down = (e: PointerEvent) => {
    dragging = true;
    sx = px = e.clientX;
    pt = e.timeStamp;
    spin = 0;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn)); // so it never unwinds several turns
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    aim.x = clamp(((e.clientX - r.left) / r.width - 0.5) * 1.6, -0.7, 0.7);
    aim.y = clamp((0.35 - (e.clientY - r.top) / r.height) * 1.2, -0.5, 0.5);
    dirty = true;
    if (!dragging) return;
    const d = ((e.clientX - px) / Math.max(1, r.width)) * Math.PI * 1.5;
    spin = clamp(d / (Math.max(1, e.timeStamp - pt) / 1000), -6, 6);
    turn += d;
    px = e.clientX;
    pt = e.timeStamp;
  };
  const up = (e: PointerEvent) => {
    if (dragging && e.type === "pointerup" && Math.abs(e.clientX - sx) < 6) cheer();
    dragging = false;
  };
  const leave = () => {
    aim.x = aim.y = 0;
  };
  const events: [string, (e: PointerEvent) => void][] = [
    ["pointerdown", down],
    ["pointermove", move],
    ["pointerup", up],
    ["pointercancel", up],
    ["pointerleave", leave],
  ];
  for (const [n, f] of events) canvas.addEventListener(n, f as EventListener);
  run();

  return {
    setLook: (l) => {
      look = l;
      paint();
      if (l.level === shown) return;
      load(l.level)
        .then((m) => {
          if (gone || look.level !== l.level) return;
          shown = l.level;
          fit(m, l.level);
          cheer();
        })
        .catch(() => {}); // keeps the body it has
    },
    setActive: (on) => {
      if (on === active) return;
      active = on;
      run();
    },
    setCalm: (on) => {
      calm = on;
      dirty = true;
    },
    cheer,
    dispose: () => {
      gone = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      for (const [n, f] of events) canvas.removeEventListener(n, f as EventListener);
      for (const g of own) g.dispose();
      for (const m of [bodySkin.m, armSkin.m, horn.m, ink, glint, lidMat, browMat, steel, tube, shadowMat]) m.dispose();
      shadowMap.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
