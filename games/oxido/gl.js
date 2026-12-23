/* Renderer, post-processing, procedural textures, particles and geometry helpers. */
const V3 = THREE.Vector3, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(36, 1, .1, 900);

/* ---------- tileable noise: r large fbm, g fine fbm, b cells, a white ---------- */
const noiseTex = (() => {
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(7);
  const lat = [0, 1].map(() => Float32Array.from({ length: 65536 }, r));
  const vn = (L, x, y, p) => {
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const g = (a, b) => L[((b % p + p) % p) * 256 + ((a % p + p) % p)];
    return lerp(lerp(g(xi, yi), g(xi + 1, yi), fx), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), fx), fy);
  };
  const fbm = (L, u, v, p, o) => { let s = 0, a = .5, t = 0; for (let i = 0; i < o; i++) { s += a * vn(L, u * p, v * p, p); t += a; a *= .55; p *= 2; } return s / t; };
  const K = 14, pts = Array.from({ length: K * K }, () => [r(), r()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4, u0 = x / N, v0 = y / N, u = u0 + (fbm(lat[1], u0, v0, 9, 3) - .5) * .22, v = v0 + (fbm(lat[0], v0, u0, 11, 3) - .5) * .22; // domain warp hides the lattice
    d[i] = clamp((fbm(lat[0], u, v, 4, 5) - .5) * 1.9 + .5, 0, 1) * 255;
    d[i + 1] = clamp((fbm(lat[1], u, v, 16, 4) - .5) * 1.8 + .5, 0, 1) * 255;
    let m = 9; const cx = Math.floor(u0 * K), cy = Math.floor(v0 * K);
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      const q = pts[((cy + b + K) % K) * K + (cx + a + K) % K];
      m = Math.min(m, Math.hypot(cx + a + q[0] - u0 * K, cy + b + q[1] - v0 * K));
    }
    d[i + 2] = clamp(m, 0, 1) * 255; d[i + 3] = r() * 255;
  }
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
})();
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

/* ---------- material patching: keeps three's PBR and shadows, adds our own GLSL ---------- */
function patch(mat, o) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uNoise: { value: noiseTex } }, o.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;' + (o.vHead || '') + '\n').replace('#include <begin_vertex>', `#include <begin_vertex>
      ${o.vMain || ''}
      { vec4 wq = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wq = instanceMatrix * wq;
      #endif
      vW = (modelMatrix * wq).xyz; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; varying vec3 vW;' + (o.fHead || '') + '\n')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (o.color || ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (o.rough || ''))
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + (o.metal || ''))
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (o.normal || ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (o.emis || ''))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (o.lights || ''));
  };
  mat.customProgramCacheKey = () => o.key; return mat;
}
const BUMP = `vec3 bumpN(vec3 n, float h){ vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,n), b=cross(n,dx); float det=dot(dx,a);
  return normalize(abs(det)*n - sign(det)*(dFdx(h)*a + dFdy(h)*b)); }`;

/* ---------- merged primitive builder ---------- */
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; }
  add(g, color = '#fff', x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
    const m = new THREE.Matrix4().compose(new V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new V3(...s) : new V3(s, s, s));
    g = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(m); const c = new THREE.Color(color);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i));
      this.c.push(c.r, c.g, c.b); this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    return this;
  }
  box(w, h, d, color, x, y, z, rx, ry, rz) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  cyl(r1, r2, h, color, x, y, z, rx, ry, rz, seg = 18) { return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, x, y, z, rx, ry, rz); }
  tube(pts, r, color, seg = 14) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V3(...p))), seg, r, 8), color); }
  geo() {
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('uv', f(this.u, 2)); return g;
  }
  mesh(mat, shadow = true) { const m = new THREE.Mesh(this.geo(), mat); m.castShadow = m.receiveShadow = shadow; return m; }
}

/* ---------- post: HDR target, blur pyramid, bloom + tilt-shift + grade ---------- */
const POST = (() => {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc.add(quad);
  const vs = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const mk = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false });
  const down = mk({ t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ return min(texture2D(t,v+o*px).rgb, vec3(24.)); }
    void main(){ vec3 a=s(vec2(-1,-1)),b=s(vec2(1,-1)),c=s(vec2(-1,1)),d=s(vec2(1,1));
      if(first>.5){ vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b))));
        gl_FragColor=vec4((a*w.x+b*w.y+c*w.z+d*w.w)/(w.x+w.y+w.z+w.w),1.); }
      else gl_FragColor=vec4((a+b+c+d)*.125+s(vec2(0))*.5,1.); }`);
  const up = mk({ t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .6 } }, `uniform sampler2D t,b; uniform vec2 px; uniform float k;
    vec3 s(vec2 o){ return texture2D(t,v+o*px).rgb; }
    void main(){ vec3 c=(s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,1))+s(vec2(0,-1)))*2.+s(vec2(-1,-1))+s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(0))*4.;
      gl_FragColor=vec4(mix(texture2D(b,v).rgb,c/16.,k),1.); }`);
  const out = mk({ t: { value: null }, b: { value: null }, s: { value: null }, time: { value: 0 }, tilt: { value: .8 }, focus: { value: .5 }, bloom: { value: .1 }, asp: { value: 1 }, lift: { value: new V3(0, 0, 0) }, gain: { value: new V3(1, 1, 1) }, expo: { value: 1.45 }, fade: { value: 0 }, speed: { value: 0 } }, `
    uniform sampler2D t,b,s; uniform float time,tilt,focus,bloom,asp,expo,fade,speed; uniform vec3 lift,gain;
    vec3 aces(vec3 x){ x*=.72; const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777), B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
      x=A*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(B*x,0.,1.); }
    void main(){ vec2 q=v-.5; float r=dot(q*vec2(mix(1.,asp,.5),1.),q*vec2(mix(1.,asp,.5),1.));
      vec2 ca=q*r*.006*(1.+speed*2.);
      vec3 c=vec3(texture2D(t,v+ca).r,texture2D(t,v).g,texture2D(t,v-ca).b);
      vec3 bl=texture2D(b,v).rgb;
      float ts=smoothstep(.24,.56,abs(v.y-focus))*tilt; ts=max(ts,smoothstep(.12,.4,r)*speed);
      c=mix(c,texture2D(s,v).rgb,ts*.85);
      c=mix(c,bl,bloom);
      c*=expo*(1.-r*.75); c=aces(c);
      c=pow(c,vec3(1./2.2)); c=c*gain+lift*(1.-c);
      float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.09);
      c+=(fract(sin(dot(v*913.+time,vec2(12.99,78.23)))*43758.5)-.5)*.018;
      gl_FragColor=vec4(c*(1.-fade),1.); }`);
  let main, dn = [], ups = [];
  const ht = (w, h, o) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const P = {
    u: out.uniforms,
    resize(w, h) {
      [main, ...dn, ...ups].forEach(t => t && t.dispose()); dn = []; ups = [];
      main = ht(w, h, { samples: 4, depthBuffer: true });
      for (let i = 1; i < 7; i++) dn.push(ht(Math.max(2, w >> i), Math.max(2, h >> i)));
      for (let i = 0; i < 5; i++) ups.push(ht(dn[i].width, dn[i].height));
      out.uniforms.asp.value = w / h;
    },
    pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(sc, cam); },
    render(scene, time) {
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      let src = main; const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      dn.forEach((d, i) => { down.uniforms.t.value = src.texture; down.uniforms.first.value = i ? 0 : 1; down.uniforms.px.value.set(.5 / d.width, .5 / d.height); P.pass(down, d); src = d; });
      for (let i = 4; i >= 0; i--) { up.uniforms.t.value = src.texture; up.uniforms.b.value = dn[i].texture; up.uniforms.k.value = i ? .62 : .5; up.uniforms.px.value.set(1 / src.width, 1 / src.height); P.pass(up, ups[i]); src = ups[i]; }
      const o = out.uniforms; o.t.value = main.texture; o.b.value = ups[1].texture; o.s.value = ups[0].texture; o.time.value = time % 10;
      P.pass(out, null); renderer.shadowMap.autoUpdate = sh;
    }
  };
  return P;
})();

/* ---------- planar reflection of the plane y=0 ---------- */
const MIRROR = (() => {
  const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cam = new THREE.PerspectiveCamera(), mat = new THREE.Matrix4(), e = new V3(), f = new V3(), up = new V3();
  return {
    rt, mat, on: true, uniforms: { uRef: { value: rt.texture }, uRefM: { value: mat }, uRefOn: { value: 1 } },
    render(scene, hide) {
      this.uniforms.uRefOn.value = this.on ? 1 : 0; if (!this.on) return;
      camera.updateMatrixWorld(); e.setFromMatrixPosition(camera.matrixWorld); camera.getWorldDirection(f); f.add(e);
      up.set(0, 1, 0).applyQuaternion(camera.quaternion); up.y *= -1;
      cam.position.set(e.x, -e.y, e.z); cam.up.copy(up); cam.lookAt(f.x, -f.y, f.z);
      cam.projectionMatrix.copy(camera.projectionMatrix); cam.projectionMatrixInverse.copy(camera.projectionMatrixInverse); cam.updateMatrixWorld();
      mat.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      hide.forEach(o => o.visible = false); const sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = sh; hide.forEach(o => o.visible = true);
    }
  };
})();

/* ---------- particles: one pool, premultiplied so smoke and sparks share it ---------- */
class Particles {
  constructor(scene, n = 420) {
    this.n = n; this.i = 0; this.d = Array.from({ length: n }, () => ({ l: 0 }));
    const g = new THREE.BufferGeometry(), a = (k, s) => { const b = new THREE.BufferAttribute(new Float32Array(n * s), s); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); return b.array; };
    this.p = a('position', 3); this.c = a('col', 4); this.s = a('sz', 2); this.g = g;
    this.u = { h: { value: 800 }, uNoise: { value: noiseTex } };
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'attribute vec4 col; attribute vec2 sz; uniform float h; varying vec4 c; varying float a; void main(){ c=col; a=sz.y; vec4 m=modelViewMatrix*vec4(position,1.); gl_PointSize=min(sz.x*h/-m.z,220.); gl_Position=projectionMatrix*m; }',
      fragmentShader: 'varying vec4 c; varying float a; uniform sampler2D uNoise; void main(){ float d=length(gl_PointCoord-.5)*2.; float n=texture2D(uNoise,gl_PointCoord*.3+c.rg).r; float k=smoothstep(1.,.15,d+(n-.5)*.5*(1.-a))*c.a; gl_FragColor=vec4(c.rgb*k,k*(1.-a)); }'
    }));
    this.m.frustumCulled = false; scene.add(this.m);
  }
  emit(x, y, z, vx, vy, vz, col, o = {}) {
    const q = this.d[this.i = (this.i + 1) % this.n], c = new THREE.Color(col), k = o.hdr || 1;
    Object.assign(q, { x, y, z, vx, vy, vz, r: c.r * k, g: c.g * k, b: c.b * k, l: o.life || .6, m: o.life || .6, s: o.size || .05, gr: o.grow || 0, G: o.grav ?? 9, dr: o.drag || 0, a: o.alpha ?? 1, add: o.add || 0, fl: o.floor ?? 0 });
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      const q = this.d[i]; if (q.l <= 0) { this.s[i * 2] = 0; this.c[i * 4 + 3] = 0; continue; }
      q.l -= dt; q.vy -= q.G * dt; const f = Math.exp(-q.dr * dt); q.vx *= f; q.vy *= f; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.gr * dt;
      if (q.y < q.fl + .01) { q.y = q.fl + .01; q.vy *= -.3; q.vx *= .6; q.vz *= .6; }
      this.p.set([q.x, q.y, q.z], i * 3); this.c.set([q.r, q.g, q.b, q.a * clamp(q.l / q.m * 1.6, 0, 1)], i * 4); this.s[i * 2] = q.s; this.s[i * 2 + 1] = q.add;
    }
    for (const k of ['position', 'col', 'sz']) this.g.attributes[k].needsUpdate = true;
  }
}

/* ---------- sky dome with sun, clouds and two parallax ridges ---------- */
function makeSky(p) {
  const u = { top: { value: new THREE.Color(p.top) }, mid: { value: new THREE.Color(p.mid) }, low: { value: new THREE.Color(p.low) }, sunC: { value: new THREE.Color(p.sun).multiplyScalar(p.sunK || 1) }, sunD: { value: new V3(...p.dir).normalize() }, ridge: { value: new THREE.Color(p.ridge) }, cl: { value: p.clouds ?? .5 }, stars: { value: p.stars || 0 }, uX: { value: 0 }, time: { value: 0 }, uNoise: { value: noiseTex } };
  const m = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
    uniforms: u, side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 top,mid,low,sunC,sunD,ridge; uniform float cl,stars,uX,time; uniform sampler2D uNoise;
    void main(){ vec3 n=normalize(d); float y=n.y; float az=atan(n.x,-n.z);
      vec3 c=mix(low,mid,smoothstep(-.02,.16,y)); c=mix(c,top,smoothstep(.08,.65,y));
      float s=max(dot(n,sunD),0.); c+=sunC*(pow(s,7.)*.16+pow(s,60.)*.35+smoothstep(.9988,.9994,s)*9.);
      vec2 q=n.xz/(max(y,0.)+.22); float f=texture2D(uNoise,q*.09+vec2(time*.002+uX*.0001,0.)).r*.65+texture2D(uNoise,q*.31).r*.35;
      float k=smoothstep(.5,.78,f)*cl*smoothstep(.02,.22,y); c=mix(c,mix(mid*1.15,sunC*.16+low,.45+.4*s),k*.8);
      c+=stars*step(.9965,texture2D(uNoise,vec2(az,y)*1.7).a)*smoothstep(.1,.5,y)*1.6;
      for(int i=0;i<2;i++){ float g=float(i); float h=.014-.008*g+(texture2D(uNoise,vec2(az*(.16+.1*g)+uX*(.00016+.0003*g)+g*.4,.3+g*.3)).r-.4)*(.06-.02*g);
        c=mix(c,mix(ridge,low,.62-.3*g),smoothstep(-.0015,.0015,h-y)); }
      gl_FragColor=vec4(c,1.); }` }));
  m.renderOrder = -10; m.frustumCulled = false; m.u = u; return m;
}
const pmrem = new THREE.PMREMGenerator(renderer);
