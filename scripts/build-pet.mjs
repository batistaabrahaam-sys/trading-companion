/**
 * Sculpts the mascot (an original cartoon penguin) as distance fields and writes one file per body level to
 * public/models/pet. Occlusion is baked per vertex, so every muscle groove reads without shadows at run time.
 *   node scripts/build-pet.mjs
 *
 * File: uint32 header length, JSON header (parts, scale, anchors), then for each part int16 positions,
 * int8 normals, uint8 occlusion, int8 black/white mask (each 4-byte aligned) and uint16 indices.
 */
import { mkdirSync, writeFileSync } from "node:fs";

const len = Math.hypot, mixn = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ss = (a, b, x) => {
  const t = cl((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * h * k / 6;
};
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (p, c, r, rot = 0) => {
  let x = p[0] - c[0], y = p[1] - c[1];
  const z = p[2] - c[2];
  if (rot) {
    const s = Math.sin(rot), o = Math.cos(rot);
    [x, y] = [x * o + y * s, -x * s + y * o];
  }
  const a = len(x / r[0], y / r[1], z / r[2]), b = len(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2);
  return b < 1e-9 ? -Math.min(...r) : a * (a - 1) / b;
};
const slab = (p, c, r, rot = 0, n = 3.4) => {
  let x = p[0] - c[0], y = p[1] - c[1];
  const z = p[2] - c[2];
  if (rot) {
    const s = Math.sin(rot), o = Math.cos(rot);
    [x, y] = [x * o + y * s, -x * s + y * o];
  }
  const q = (Math.abs(x / r[0]) ** n + Math.abs(y / r[1]) ** n + Math.abs(z / r[2]) ** n) ** (1 / n);
  return (q - 1) * Math.min(...r) * mixn(1, 1.6, cl(q - 1));
};
const cap = (p, a, b, ra, rb) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = cl((d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2));
  return len(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) - mixn(ra, rb, t);
};
/** height of the head centre: the chick is lower */
const headY = (s) => 1.53 - 0.36 * s.young;
/** the chick's body is the adult body squeezed downwards */
const squeeze = (s) => 1 + 0.42 * s.young;
const trunk = (p, m, w) => smin(ell(p, [0, mixn(0.58, 0.56, m), mixn(0.03, 0, m)], [mixn(0.42, 0.3, m) * w, mixn(0.42, 0.36, m), mixn(0.37, 0.25, m) * w]), ell(p, [0, mixn(0.94, 1, m), -0.01], [mixn(0.34, 0.47, m) * w, mixn(0.36, 0.27, m), mixn(0.29, 0.275, m) * w]), mixn(0.25, 0.16, m));
const torso = (s) => {
  const zs = (x, y) => {
    let z = 0.7;
    for (let i = 0; i < 50; i++) z -= trunk([x, y, z], s.m, 1 - 0.2 * s.thin) * 0.8;
    return z;
  };
  const ROWS = [0.79, 0.665, 0.535].map((y) => [y, zs(0.09, y)]), ZC = Math.min(zs(0.17, 0.99), 0.27);
  return (p0) => {
    const HY = headY(s), q = squeeze(s), p = [Math.abs(p0[0]), p0[1] * q, p0[2]], m = s.m, t = s.thin, w = 1 - 0.2 * t;
    let d = trunk(p, m, w);
    if (m > 0.05) {
      d = smin(d, ell(p, [0.3, 0.86, -0.09], [0.17 * m, 0.27, 0.16], 0.28), 0.07);
      d = smin(d, cap(p, [0.06, 1.3, -0.05], [0.36, 1.13, -0.04], 0.13 * m, 0.1 * m), 0.08);
      const k = mixn(0.09, 0.022, m);
      let c = slab(p, [0.196, 1.015, ZC - 0.045], [0.19, 0.142, 0.045 + 0.05 * m], -0.1, 3.2);
      c = smax(c, -(p[0] - 0.011 * m), 0.018);
      c = smin(c, ell(p, [0.2, 1.12, 0.12], [0.2, 0.12, 0.1]), 0.09);
      d = smin(d, c, k);
      ROWS.forEach(([y, z], i) => {
        d = smin(d, slab(p, [0.089 - i * 4e-3, y, z - 0.014], [0.079 - i * 6e-3, 0.058, 0.018 + 0.036 * m], 0.05, 3), k * 0.7);
      });
      }
    d = smin(d, ell(p, [0.16, 0.25, 0.01], [mixn(0.17, 0.18, m), 0.2, 0.185]), 0.14);
    d = smin(d, cap(p, [0, 0.38, -0.22], [0, 0.22, -0.42], 0.1, 0.03), 0.1);
    d /= 1 + (q - 1) * 0.6;
    p[1] = p0[1];
    let h = ell(p, [0, HY, 0.01], [0.335, 0.315, 0.31]);
    h = smin(h, ell(p, [0.15, HY - 0.1, 0.13], [0.19, 0.16, 0.18]), 0.12);
    return smin(d, h, mixn(0.13, 0.07, m));
  };
};
const upper = (s) => (p) => {
  const m = s.m, r = mixn(0.085, 0.1, m) * (1 - 0.3 * s.thin);
  let d = cap(p, [0, 0, 0], [0, -0.3, 0], r, r * 0.82);
  if (m > 0.05) {
    d = smin(d, ell(p, [0.015, -0.03, 0], [mixn(0.1, 0.165, m), mixn(0.12, 0.165, m), mixn(0.1, 0.16, m)]), 0.05);
    d = smin(d, ell(p, [0.05 * m + (s.flex ?? 0) * 0.045, -0.2, 0.03], [mixn(0.08, 0.112, m) + (s.flex ?? 0) * 0.03, 0.145 - (s.flex ?? 0) * 0.03, mixn(0.08, 0.1, m)]), 0.03);
    d = smin(d, ell(p, [-0.052 * m, -0.19, -0.02], [mixn(0.08, 0.108, m), 0.155, mixn(0.08, 0.105, m)]), 0.035);
  }
  return d;
};
const fore = (s) => (p) => {
  const m = s.m, q = 1 - 0.25 * s.thin;
  let d = cap(p, [0, 0, 0], [0, -0.26, 0], mixn(0.075, 0.09, m) * q, 0.055 * q);
  if (m > 0.05) {
    d = smin(d, ell(p, [0.024, -0.075, 0.02], [mixn(0.07, 0.094, m), 0.15, mixn(0.07, 0.095, m)]), 0.035);
    d = smin(d, ell(p, [-0.03, -0.085, -0.01], [mixn(0.065, 0.084, m), 0.15, mixn(0.065, 0.088, m)]), 0.035);
  }
  for (const [z, y, r] of [[-0.062, -0.4, 0.045], [0, -0.435, 0.05], [0.062, -0.405, 0.045]]) d = smin(d, cap([p[0], p[1], p[2] * 1.5], [z * 0.5, -0.27, 0], [z * 1.25, y, 0], 0.066, r), 0.035);
  return d;
};
const beakT = (p) => {
  const x = p[0] * 0.92;
  let d = cap([x, p[1] + Math.max(0, p[2]) ** 2 * 1.1, p[2]], [0, 0.01, -0.05], [0, 0, 0.15], 0.085, 0.03);
  return smax(d, -(p[1] + 0.03 + Math.max(0, p[2]) ** 2 * 1.1), 0.02);
};
const beakB = (p) => {
  const d = cap([p[0] * 0.95, p[1] + Math.max(0, p[2]) ** 2 * 0.9, p[2]], [0, -0.02, -0.05], [0, -0.03, 0.1], 0.07, 0.025);
  return smax(d, p[1] + 0.036 + Math.max(0, p[2]) ** 2 * 1, 0.026);
};
const foot = (p) => {
  let d = 9;
  for (const a of [-0.42, 0, 0.42]) d = smin(d, cap([p[0], p[1] * 1.12, p[2]], [0, 0.06, -0.01], [Math.sin(a) * 0.22, 0.055, Math.cos(a) * 0.22], 0.075, 0.062), 0.045);
  return smin(d, cap(p, [0, 0.06, -0.03], [0, 0.17, -0.05], 0.07, 0.08), 0.06);
};
const grad = (f, p, e = 2e-3) => {
  const g = [0, 1, 2].map((i) => {
    const a = [...p], b = [...p];
    a[i] += e;
    b[i] -= e;
    return f(a) - f(b);
  });
  const l = len(...g) || 1;
  return g.map((x) => x / l);
};
function mesh(f, lo, hi, h, mask) {
  const n = lo.map((v, i) => Math.ceil((hi[i] - v) / h) + 1), id = (x, y, z) => x + n[0] * (y + n[1] * z), val = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) val[id(x, y, z)] = f([lo[0] + x * h, lo[1] + y * h, lo[2] + z * h]);
  const vm = /* @__PURE__ */ new Map(), P = [], N = [], A = [], K = [], I = [];
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    const v = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => val[id(x + (i & 1), y + (i >> 1 & 1), z + (i >> 2))]);
    if (v.every((q) => q > 0) || v.every((q) => q <= 0)) continue;
    const s = [0, 0, 0];
    let k = 0;
    for (let i = 0; i < 8; i++) for (const [b, a] of [[1, 0], [2, 1], [4, 2]]) if (!(i & b) && v[i] > 0 !== v[i | b] > 0) {
      const t = v[i] / (v[i] - v[i | b]);
      s[0] += (i & 1) + (a === 0 ? t : 0);
      s[1] += (i >> 1 & 1) + (a === 1 ? t : 0);
      s[2] += (i >> 2) + (a === 2 ? t : 0);
      k++;
    }
    let p = [lo[0] + (x + s[0] / k) * h, lo[1] + (y + s[1] / k) * h, lo[2] + (z + s[2] / k) * h];
    for (let i = 0; i < 3; i++) {
      const g3 = grad(f, p), d = f(p);
      p = p.map((q, j) => q - d * g3[j]);
    }
    const g2 = grad(f, p, 4e-3);
    let ao = 0;
    for (const [o, w] of [[0.015, 7], [0.035, 4.5], [0.07, 2.4], [0.13, 1.1]]) ao += w * Math.max(0, o - f([p[0] + g2[0] * o, p[1] + g2[1] * o, p[2] + g2[2] * o]));
    vm.set(id(x, y, z), P.length / 3);
    P.push(...p);
    N.push(...g2);
    A.push(cl(1 - ao * 1.25));
    K.push(mask ? mask(p) : -0.1);
  }
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const a = val[id(x, y, z)] <= 0;
    for (const [d, q] of [[[1, 0, 0], [[0, 0, 0], [0, -1, 0], [0, -1, -1], [0, 0, -1]]], [[0, 1, 0], [[0, 0, 0], [0, 0, -1], [-1, 0, -1], [-1, 0, 0]]], [[0, 0, 1], [[0, 0, 0], [-1, 0, 0], [-1, -1, 0], [0, -1, 0]]]]) {
      if (a === val[id(x + d[0], y + d[1], z + d[2])] <= 0) continue;
      const [i, j, k, l] = q.map((c) => vm.get(id(x + c[0], y + c[1], z + c[2])));
      I.push(...a ? [k, l, i, j, k, i] : [i, k, j, i, l, k]);
    }
  }
  return { P, N, A, K, I };
}
const front = (s) => (p) => {
  const x = Math.abs(p[0]), HY = headY(s), y = p[1] < HY - 0.2 ? p[1] * squeeze(s) : p[1], m = s.m;
  if (p[2] < -0.02) return -0.1;
  const pts = [[0.1, mixn(0.2, 0.17, m)], [0.3, mixn(0.31, 0.235, m)], [0.55, mixn(0.345, 0.25, m)], [0.78, mixn(0.33, 0.27, m)], [0.93, mixn(0.275, 0.385, m)], [1.08, mixn(0.21, 0.37, m)], [1.2, 0.17], [1.3, 0.19], [1.4, 0.24]];
  let bw = pts[0][1];
  for (let i = 1; i < pts.length; i++) if (y > pts[i - 1][0]) {
    const q = (n) => pts[cl(n, 0, pts.length - 1)][1], u = cl((y - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])), a = q(i - 2), b = q(i - 1), c = q(i), e2 = q(i + 1);
    bw = 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - e2) * u * u + (3 * b - a - 3 * c + e2) * u ** 3);
  }
  const bib = Math.min(bw * (1 - 0.15 * s.thin) - x, (y - 0.12) * 0.8, (HY - 0.17 - p[1]) * 0.6);
  const e = len(x / 0.292, (y - (HY - 0.07)) / 0.265), top = HY + 0.168 - 3 * (x - 0.15) ** 2 - 0.135 * ss(0.13, 0, x);
  return Math.max(bib, Math.min((1 - e) * 0.27, (top - y) * 0.9));
};

/** m: muscle 0-1, thin: underfed 0-1, young: chick 0-1 */
const LEVELS = {
  chick: { m: 0, thin: 0, young: 1 },
  thin: { m: 0, thin: 1, young: 0 },
  normal: { m: 0, thin: 0, young: 0 },
  fit: { m: 0.35, thin: 0, young: 0 },
  strong: { m: 0.68, thin: 0, young: 0 },
  elite: { m: 1, thin: 0, young: 0 },
};
const SCALE = 1 / 14000;
const MASK = 0.06;
const unit = (v) => Math.min(1, Math.max(-1, v));
const pad = (b, fill = 0) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, fill)]);

function pack(name, meshes, extra = {}) {
  const parts = [], blobs = [];
  for (const [part, m] of meshes) {
    if (m.P.length / 3 > 65535) throw new Error(`${name}/${part}: too many vertices`);
    // closed and facing outwards: positive volume, every edge shared
    let vol = 0;
    const edges = new Map();
    for (let i = 0; i < m.I.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => m.P.slice(m.I[i + k] * 3, m.I[i + k] * 3 + 3));
      vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
      for (const [u, w] of [[0, 1], [1, 2], [2, 0]]) {
        const k = Math.min(m.I[i + u], m.I[i + w]) * 65536 + Math.max(m.I[i + u], m.I[i + w]);
        edges.set(k, (edges.get(k) ?? 0) + 1);
      }
    }
    if (!(vol > 0) || [...edges.values()].some((n) => n % 2)) throw new Error(`${name}/${part}: bad mesh, volume ${vol}`);
    parts.push({ name: part, vertices: m.P.length / 3, indices: m.I.length });
    blobs.push(pad(Buffer.from(Int16Array.from(m.P, (v) => Math.round(v / SCALE)).buffer)));
    blobs.push(pad(Buffer.from(Int8Array.from(m.N, (v) => Math.round(v * 127)).buffer)));
    blobs.push(pad(Buffer.from(Uint8Array.from(m.A, (v) => Math.round(v * 255)).buffer)));
    blobs.push(pad(Buffer.from(Int8Array.from(m.K, (v) => Math.round(unit(v / MASK) * 127)).buffer)));
    blobs.push(pad(Buffer.from(Uint16Array.from(m.I).buffer)));
  }
  const head = pad(Buffer.from(JSON.stringify({ scale: SCALE, parts, ...extra })), 32);
  const size = Buffer.alloc(4);
  size.writeUInt32LE(head.length);
  const out = Buffer.concat([size, head, ...blobs]);
  writeFileSync(new URL(`../public/models/pet/${name}.bin`, import.meta.url), out);
  console.log(name, parts.map((p) => `${p.name} ${p.vertices}`).join(", "), out.length, "bytes");
}

mkdirSync(new URL("../public/models/pet", import.meta.url), { recursive: true });
const only = process.argv[2];
for (const [name, s] of Object.entries(LEVELS)) {
  if (only && only !== name) continue;
  const f = torso(s), HY = headY(s), q = squeeze(s);
  const hit = (x, y) => {
    let z = 0.7;
    for (let i = 0; i < 80; i++) z -= f([x, y, z]) * 0.7;
    return { at: [x, y, z], n: grad(f, [x, y, z]) };
  };
  const round = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v)));
  pack(
    name,
    [
      ["torso", mesh(f, [-0.72, 0, -0.55], [0.72, 1.95, 0.5], 0.023, front(s))],
      ["upper", mesh(upper(s), [-0.28, -0.42, -0.26], [0.28, 0.24, 0.26], 0.021)],
      ["fore", mesh(fore(s), [-0.2, -0.54, -0.2], [0.2, 0.18, 0.2], 0.019)],
    ],
    round({
      eye: hit(0.142, HY + 0.045),
      beak: hit(0, HY - 0.075).at,
      neck: HY - 0.31,
      shoulder: [mixn(0.315, 0.47, s.m) - 0.07 * s.thin, mixn(1.06, 1.09, s.m) / q, -0.01],
      arm: 1 - 0.28 * s.young,
    }),
  );
}
if (!only || only === "common")
  pack("common", [
    ["beakTop", mesh(beakT, [-0.14, -0.1, -0.16], [0.14, 0.14, 0.22], 0.012)],
    ["beakLow", mesh(beakB, [-0.12, -0.16, -0.16], [0.12, 0.05, 0.18], 0.009)],
    ["foot", mesh(foot, [-0.24, -0.06, -0.18], [0.24, 0.32, 0.36], 0.02)],
  ]);
