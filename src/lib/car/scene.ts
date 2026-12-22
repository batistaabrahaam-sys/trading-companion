import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { CarSettings } from "@/types/domain";

/** Browser only: load this module with a dynamic import (three.js must stay out of the server bundle). */

export type CarLook = Pick<CarSettings, "paint" | "wheels" | "calipers" | "finish">;
export interface CarScene {
  setLook: (look: CarLook) => void;
  setSpin: (on: boolean) => void;
  /** false stops drawing (off screen, hidden tab, or covered by the dialog) */
  setActive: (on: boolean) => void;
  dispose: () => void;
}

const PART = { paint: "TwiXeR_992_carPaint.003", wheels: "TwiXeR_992_wheels_chrome_1", calipers: "amdb11_caliper.002" };
const FINISH = {
  gloss: { metalness: 0.1, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03 },
  metallic: { metalness: 0.8, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04 },
  matte: { metalness: 0.25, roughness: 0.62, clearcoat: 0, clearcoatRoughness: 0 },
} as const;
const SPIN = 0.4; // rad/s
const FOV = 20;
/** Space the car needs while it turns, in metres. */
const FIT_W = 5;
const FIT_H = 2.5;

let model: Promise<THREE.Group> | null = null;
/** Downloaded and decoded once, shared by the card and the dialog. */
function loadModel() {
  model ??= new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync("/models/gt3-rs.glb")
    .then((g) => g.scene)
    .catch((e) => {
      model = null; // let the next attempt retry
      throw e;
    });
  return model;
}

export async function createCarScene(canvas: HTMLCanvasElement, look: CarLook, opts: { spin: boolean; lowPower: boolean }): Promise<CarScene> {
  const [source, ground] = await Promise.all([loadModel(), new THREE.TextureLoader().loadAsync("/models/gt3-rs-ground.webp")]);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.74;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.lowPower ? 1 : 2));

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const env = pmrem.fromScene(room, 0.02);
  scene.environment = env.texture;
  room.dispose();
  pmrem.dispose();
  const key = new THREE.DirectionalLight("#ffffff", 1.2);
  key.position.set(3, 6, 5);
  const rim = new THREE.DirectionalLight("#9db4ff", 1.8);
  rim.position.set(-6, 3, -4);
  scene.add(key, rim);

  // materials are cloned so each view has its own colors; geometry and textures are shared
  const car = source.clone(true);
  const paint = new THREE.MeshPhysicalMaterial();
  const wheels = new THREE.MeshStandardMaterial({ metalness: 0.75, roughness: 0.35 });
  const calipers = new THREE.MeshStandardMaterial({ metalness: 0.1, roughness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: "#0a0d14", metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.62, depthWrite: false });
  car.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const name = (o.material as THREE.Material).name;
    if (name === PART.paint) o.material = paint;
    else if (name === PART.wheels) o.material = wheels;
    else if (name === PART.calipers) o.material = calipers;
    else if (name.startsWith("TwiXeR_992_glass.")) o.material = glass;
  });
  const box = new THREE.Box3().setFromObject(car);
  const c = box.getCenter(new THREE.Vector3());
  car.position.set(car.position.x - c.x, car.position.y - box.min.y, car.position.z - c.z);

  const groundGeo = new THREE.PlaneGeometry(3.6, 6);
  const groundMat = new THREE.MeshBasicMaterial({ map: ground, transparent: true, depthWrite: false, toneMapped: false });
  const shadow = new THREE.Mesh(groundGeo, groundMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;

  const turntable = new THREE.Group();
  turntable.add(shadow, car);
  turntable.rotation.y = 0.95;
  scene.add(turntable);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  let spin = opts.spin;
  let active = true;
  let dragging = false;
  let velocity = 0;
  let dirty = true;
  let raf = 0;
  let last = 0;

  const applyLook = (l: CarLook) => {
    paint.color.set(l.paint);
    Object.assign(paint, FINISH[l.finish]);
    paint.needsUpdate = true; // clearcoat on/off changes the shader
    wheels.color.set(l.wheels);
    calipers.color.set(l.calipers);
    dirty = true;
  };
  applyLook(look);

  const resize = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const t = 2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const d = Math.max(FIT_W / (t * camera.aspect), FIT_H / t);
    camera.position.set(0, d * 0.2, d);
    camera.lookAt(0, 0.72, 0);
    camera.updateProjectionMatrix();
    dirty = true;
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (opts.lowPower && now - last < 32) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!dragging) {
      if (Math.abs(velocity) > 0.02) {
        turntable.rotation.y += velocity * dt;
        velocity *= Math.exp(-3 * dt);
        dirty = true;
      } else if (spin) {
        turntable.rotation.y += SPIN * dt;
        dirty = true;
      }
    }
    if (!dirty) return;
    dirty = false;
    renderer.render(scene, camera);
  };
  const run = () => {
    cancelAnimationFrame(raf);
    if (!active) return;
    last = performance.now();
    dirty = true;
    raf = requestAnimationFrame(frame);
  };

  // drag sideways to turn; vertical swipes still scroll the page (touch-action: pan-y)
  let px = 0;
  let pt = 0;
  const down = (e: PointerEvent) => {
    dragging = true;
    velocity = 0;
    px = e.clientX;
    pt = e.timeStamp;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!dragging) return;
    const turn = ((e.clientX - px) / Math.max(1, canvas.clientWidth)) * Math.PI * 1.6;
    const dt = Math.max(1, e.timeStamp - pt) / 1000;
    velocity = THREE.MathUtils.clamp(turn / dt, -6, 6);
    turntable.rotation.y += turn;
    px = e.clientX;
    pt = e.timeStamp;
    dirty = true;
  };
  const up = (e: PointerEvent) => {
    if (e.timeStamp - pt > 80) velocity = 0; // held still before letting go
    dragging = false;
  };
  const restored = () => (dirty = true);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("webglcontextrestored", restored);
  run();

  return {
    setLook: applyLook,
    setSpin: (on) => {
      spin = on;
    },
    setActive: (on) => {
      if (on === active) return;
      active = on;
      run();
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("webglcontextrestored", restored);
      for (const m of [paint, wheels, calipers, glass, groundMat]) m.dispose();
      groundGeo.dispose();
      ground.dispose();
      env.dispose();
      renderer.dispose();
    },
  };
}
