/* Procedural cars. The body is one lofted mesh; glass, lights, seams, arches, rust, foam and
   paint are all drawn by the body shader from per-vertex masks that the player's finger edits.
   Car space: +x front, y up, z right, ground at y=0. All designs are original. */
function pchip(pts) { // monotone cubic
  const n = pts.length, x = pts.map(p => p[0]), y = pts.map(p => p[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  return v => {
    if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1]; let i = 0; while (v > x[i + 1]) i++;
    const h = x[i + 1] - x[i], t = (v - x[i]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * y[i] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * y[i + 1] + (b - a) * h * m[i + 1];
  };
}
const CARS = {
  hatch: {
    name: 'Colibrí 92', base: 9800, power: 1, rw: .315, ax: [1.24, -1.27], x: [-1.9, 1.95], ra: .375, fl: .022, bulge: .09,
    B: [[-1.9, .27], [-1.5, .2], [1.5, .19], [1.95, .22]], S: [[-1.9, .82], [-1, .87], [.6, .84], [1.3, .77], [1.95, .62]],
    T: [[-1.9, .9], [-1.78, .99], [-1.5, 1.24], [-1.25, 1.34], [-.5, 1.39], [.1, 1.36], [.35, 1.28], [.98, .93], [1.12, .9], [1.6, .8], [1.95, .66]],
    W: [[-1.9, .74], [-1.5, .82], [0, .845], [1.3, .83], [1.7, .77], [1.95, .66]], R: [[-1.9, .68], [-1.4, .59], [-.4, .57], [.2, .585], [.95, .7], [1.2, .72], [1.95, .58]],
    ws: [1, .33, -1.4, -1.82], win: [.86, -.32, -1.45], hood: [1.86, 1.08], door: [.78, -.42], hl: [.5, .6, .16, .062, -.05, 1], tl: [.58, .76, .15, .07, 1], gr: [.27, .6, .028], lo: [.5, .34, .07], trim: [0, 0], clad: 0, wing: 'lip', plate: [.52, .52]
  },
  coupe: {
    name: 'Torino Sur 78', base: 13500, power: 1.08, rw: .315, ax: [1.32, -1.25], x: [-2.05, 2.05], ra: .38, fl: .05, bulge: .05,
    B: [[-2.05, .3], [-1.6, .22], [1.6, .2], [2.05, .24]], S: [[-2.05, .83], [0, .85], [1.6, .82], [2.05, .79]],
    T: [[-2.05, .89], [-1.95, .915], [-1.3, .94], [-1.22, .96], [-.72, 1.33], [-.5, 1.38], [.1, 1.385], [.32, 1.33], [.86, .95], [.98, .925], [1.6, .89], [2, .85], [2.05, .83]],
    W: [[-2.05, .77], [-1.7, .81], [0, .82], [1.7, .81], [2.05, .77]], R: [[-2.05, .73], [-1.25, .7], [-.6, .59], [.2, .59], [.9, .7], [1.2, .74], [2.05, .71]],
    ws: [.9, .3, -.68, -1.25], win: [.76, -.42, -.95], hood: [1.99, .97], door: [.72, -.5], hl: [.5, .66, .22, .085, 0, 0], tl: [.5, .67, .2, .07, 2], gr: [.29, .66, .085], lo: [.46, .32, .05], trim: [.42, .52], clad: 0, wing: 'duck', plate: [.47, .67]
  },
  suv: {
    name: 'Yaguar X', base: 34000, power: 1.25, rw: .385, ax: [1.45, -1.45], x: [-2.3, 2.25], ra: .46, fl: .035, bulge: .1,
    B: [[-2.3, .5], [-1.9, .36], [1.8, .34], [2.25, .4]], S: [[-2.3, 1.1], [-1.2, 1.12], [.8, 1.04], [1.6, .97], [2.25, .8]],
    T: [[-2.3, 1.16], [-2.18, 1.22], [-1.7, 1.47], [-1.2, 1.6], [-.3, 1.67], [.2, 1.62], [.42, 1.54], [1.05, 1.16], [1.22, 1.12], [1.9, 1.02], [2.25, .86]],
    W: [[-2.3, .86], [-1.8, .95], [0, .955], [1.5, .95], [1.95, .9], [2.25, .76]], R: [[-2.3, .76], [-1.6, .65], [-.4, .64], [.3, .67], [1, .8], [1.3, .83], [2.25, .66]],
    ws: [1.08, .4, -1.35, -2.1], win: [.95, -.42, -1.6], hood: [2.14, 1.2], door: [.86, -.5], hl: [.6, .8, .17, .035, -.16, 1], tl: [.5, .98, .4, .028, 3], gr: [.44, .62, .1], lo: [.56, .47, .035], trim: [0, 0], clad: .055, wing: 'roof', plate: [.62, .76]
  },
  gt: {
    name: 'Corsario GT', base: 62000, power: 1.5, rw: .335, ax: [1.38, -1.3], x: [-2.15, 2.25], ra: .385, fl: .06, bulge: .11,
    B: [[-2.15, .32], [-1.7, .16], [1.8, .13], [2.25, .16]], S: [[-2.15, .84], [-1.3, .86], [-.4, .78], [.4, .76], [1.35, .795], [1.9, .62], [2.25, .42]],
    T: [[-2.15, .9], [-1.95, .93], [-1.6, .97], [-.95, 1.13], [-.4, 1.2], [0, 1.185], [.18, 1.13], [.85, .845], [1, .83], [1.4, .825], [1.9, .66], [2.25, .46]],
    W: [[-2.15, .82], [-1.7, .93], [-1.2, .95], [-.2, .9], [.8, .91], [1.4, .93], [1.9, .86], [2.25, .68]], R: [[-2.15, .74], [-1.6, .66], [-.7, .55], [0, .56], [.8, .72], [1.3, .74], [2.25, .56]],
    ws: [.88, .17, -.6, -1.55], win: [.66, -.35, -.98], hood: [2.05, .97], door: [.62, -.5], hl: [.6, .55, .17, .042, .2, 1], tl: [.55, .76, .24, .024, 4], gr: [0, 0, 0], lo: [.52, .26, .075], trim: [0, 0], clad: 0, wing: 'gt', plate: [.24, .55]
  }
};
const FINISH = { solido: { n: 'Sólida', c: 0, u: [0, .32, 1, 0] }, metal: { n: 'Metálica', c: 450, u: [.75, .36, 1, 0] }, perla: { n: 'Perlada', c: 1100, u: [.6, .3, 1, 1] }, mate: { n: 'Mate', c: 700, u: [.25, .62, 0, 0] }, cromo: { n: 'Cromo', c: 2400, u: [1, .1, 1, 0] } };
const _shape = {};
function shape(type) {
  if (_shape[type]) return _shape[type]; const d = CARS[type], f = {}; for (const k of 'BSTWR') f[k] = pchip(d[k]);
  const rnd = [0, .06, .18, .05, .1, 0], nS = [3, 5, 7, 8, 9];
  f.section = (x, q = 1) => { // half section, bottom centre to top centre: [z,y,part]
    const nC = q < .3 ? 2 : 5;
    const b = f.B(x), s = f.S(x), t = Math.max(f.T(x), s + .02), w = f.W(x), r = Math.min(f.R(x), w * .95);
    const P = [[0, b], [w * .9, b], [w, b + (s - b) * .5], [w * .955, s], [r, t], [0, t + .035]], o = [];
    const D = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1]), mix = (a, c, k) => [lerp(a[0], c[0], k), lerp(a[1], c[1], k)];
    const cut = P.map((p, i) => i && i < 5 ? Math.min(rnd[i], D(p, P[i - 1]) * .45, D(p, P[i + 1]) * .45) : 0), part = [0, 0, 0, 1, 2];
    for (let i = 0; i < 5; i++) {
      const L = D(P[i], P[i + 1]), n = Math.max(q < .3 ? 1 : 2, Math.round(nS[i] * q));
      for (let k = i ? 1 : 0; k <= n; k++) { const e = lerp(cut[i], L - cut[i + 1], k / n) / L; o.push([...mix(P[i], P[i + 1], e), part[i]]); }
      if (i < 4) { const a = mix(P[i + 1], P[i], cut[i + 1] / L), c = mix(P[i + 1], P[i + 2], cut[i + 1] / D(P[i + 1], P[i + 2])); for (let k = 1; k <= nC; k++) { const u = k / nC; o.push([...mix(mix(a, P[i + 1], u), mix(P[i + 1], c, u), u), lerp(part[i], part[i + 1], u)]); } }
    }
    return o;
  };
  f.flare = (x, y) => { let e = 0; for (const a of d.ax) { const r = Math.hypot(x - a, y - d.rw - .015) - d.ra; e += d.fl * Math.exp(-r * r / .009); } return e; };
  f.sideZ = (x, y) => { const s = f.section(x); for (let i = 5; i < s.length - 1; i++) if (s[i][1] <= y && s[i + 1][1] >= y) return lerp(s[i][0], s[i + 1][0], (y - s[i][1]) / (s[i + 1][1] - s[i][1] || 1)) + f.flare(x, y); return f.W(x); };
  return _shape[type] = f;
}
const _bodies = {};
function bodyGeo(type, nx = 88, q = 1) {
  const key = type + nx; if (_bodies[key]) return _bodies[key];
  const d = CARS[type], f = shape(type), cap = nx > 40 ? 9 : nx > 20 ? 4 : 2, rings = [], pos = [], inf = [], idx = [];
  for (let j = 0; j < cap; j++) rings.push([d.x[0], 1 - (1 - j / cap) ** 2 * .98, -1]);
  for (let i = 0; i <= nx; i++) rings.push([lerp(d.x[0], d.x[1], i / nx), 1, 0]);
  for (let j = cap - 1; j >= 0; j--) rings.push([d.x[1], 1 - (1 - j / cap) ** 2 * .98, 1]);
  let M;
  for (const [x, k, side] of rings) {
    const h = f.section(x, q), S = f.S(x), T = Math.max(f.T(x), S + .02), R = Math.min(f.R(x), f.W(x) * .95), ym = (f.B(x) + T) * .5; M = h.length * 2 - 1;
    for (let i = 0; i < M; i++) {
      const [z, y, p] = h[i < h.length ? i : M - 1 - i], sg = i < h.length ? 1 : -1, y2 = ym + (y - ym) * k;
      const X = x + side * d.bulge * (1 - k ** 7); let Z = z * k; if (p < .6 && z > .4) Z += f.flare(X, y2) * smooth(.4, .6, z);
      pos.push(X, y2, Z * sg); inf.push(S, T, R, p);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < M - 1; i++) { const a = r * M + i, b = a + 1, c = a + M, e = c + 1; idx.push(a, b, c, b, e, c); }
  const extra = (g, X, Y, Z, rx = 0, ry = 0, rz = 0) => { // mirrors, wings: plain painted geometry in the same mesh
    g.applyMatrix4(new THREE.Matrix4().compose(new V3(X, Y, Z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(1, 1, 1)));
    const o = pos.length / 3, P = g.attributes.position; for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); inf.push(0, 0, 0, -1); }
    const flip = false, I = g.index.array; for (let i = 0; i < I.length; i += 3) idx.push(o + I[i], o + I[i + (flip ? 2 : 1)], o + I[i + (flip ? 1 : 2)]);
  };
  const bodyIdx = idx.length;
  if (nx > 40) {
    const mx = d.win[0] - .12, my = f.S(mx) + .1, mz = f.W(mx) + .06;
    for (const s of [1, -1]) { const g = new THREE.SphereGeometry(1, 16, 12); g.scale(.075, .062, .11); extra(g, mx, my, s * mz, 0, s * .25, 0); extra(new THREE.BoxGeometry(.05, .03, .14), mx + .01, my - .05, s * (mz - .09), 0, 0, 0); }
    const bx = (w, h, z, X, Y, Z, rz = 0) => extra(new THREE.BoxGeometry(w, h, z, 4, 1, 14), X, Y, Z, 0, 0, rz), xr = d.x[0];
    if (d.wing == 'lip') bx(.3, .035, 1.06, -1.52, 1.33, 0, .12);
    if (d.wing == 'roof') bx(.34, .04, 1.16, -1.72, 1.56, 0, .16);
    if (d.wing == 'duck') bx(.2, .04, 1.36, xr + .06, .965, 0, -.3);
    if (d.wing == 'gt') { bx(.32, .03, 1.7, xr + .14, 1.2, 0, -.1); for (const s of [.52, -.52]) bx(.16, .28, .025, xr + .2, 1.05, s, .25); for (const s of [.85, -.85]) bx(.36, .13, .02, xr + .14, 1.2, s, -.1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aI', new THREE.Float32BufferAttribute(inf, 4)); g.setIndex(idx); g.computeVertexNormals();
  const probe = (cap + (nx >> 1)) * M + 12;
  if (g.attributes.normal.getZ(probe) < 0) { for (let i = 0; i < bodyIdx; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.setIndex(idx); g.computeVertexNormals(); }
  // weld the seam along the bottom centre and the poles is unnecessary: both are hidden
  g.computeBoundingSphere(); return _bodies[key] = g;
}

const BODY_GLSL = `
uniform vec4 uWs,uDoor,uHL,uTL; uniform vec3 uWin,uGr,uLo; uniform vec4 uArch; uniform vec4 uHl2; uniform vec2 uHood,uTrim,uEnds; uniform float uClad,uStripe,uLit,uBrake,uSeed;
uniform vec3 uOld,uNew,uStripeC; uniform vec4 uFin; varying vec3 vP,vNo; varying vec4 vI,vM;
float gR,gM,gCC,gB,gK,gFlake; vec3 gE;
float bx(vec2 p,vec2 c,vec2 h,float r){ vec2 q=abs(p-c)-h+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float aa(float d){ return 1.-smoothstep(-.5,.5,d/max(fwidth(d),1e-5)); }
vec4 tri(vec3 p){ vec3 w=abs(vNo); w*=w*w; w/=w.x+w.y+w.z; const mat2 r=mat2(.8,.6,-.6,.8); return texture2D(uNoise,r*p.yz)*w.x+texture2D(uNoise,r*p.xz+.37)*w.y+texture2D(uNoise,r*p.xy+.71)*w.z; }
${BUMP}`;
const BODY_COLOR = `
{ float x=vP.x,y=vP.y,az=abs(vP.z),S=vI.x,T=vI.y,R=vI.z,part=vI.w; vec3 nn=normalize(vNo); bool shell=part>-.5;
  float dh=shell?max(max(az-(R-.035),max(x-uHood.x,uHood.y-x)),(1.55-part)*.2):1.;
#ifdef HOOD
  if(dh>0.) discard;
#else
  if(uDoor.w>.5&&dh<0.) discard;
#endif
  float ar=min(length(vec2(x,y)-uArch.xz),length(vec2(x,y)-uArch.yz))-uArch.w;
  if(shell&&ar<0.&&az>.3&&part<.9) discard;
  vec4 n1=tri(vP*.27+uSeed), n2=tri(vP*.93+uSeed*2.), n3=tri(vP*4.7);
  // paint layers
  float pk=smoothstep(.3,.7,vM.w+(n2.g-.5)*.5*step(.001,vM.w)*step(vM.w,.999));
  float rk=smoothstep(.35,.62,vM.z+(n2.g-.5)*.35*step(.001,vM.z)*step(vM.z,.999));
  float low=1.-smoothstep(.2,.9,y);
  float rust=smoothstep(.44,.56,n1.r*.6+n2.r*.26+n3.r*.1+n2.g*.12+low*.11-.045);
  vec3 oldc=mix(uOld,vec3(dot(uOld,vec3(.33))),.35)*(.72+.4*n1.g); 
  vec3 rc=mix(vec3(.12,.036,.016),vec3(.32,.1,.03),clamp(n2.r*.7+n1.g*.5-.1,0.,1.)); rc*=.75+.5*n3.g; rc=mix(rc,vec3(.45,.2,.07),smoothstep(.55,.85,n3.r)*.45);
  vec3 worn=mix(oldc,rc,rust); worn=mix(worn,vec3(.12),smoothstep(.0,.05,rust)*(1.-smoothstep(.05,.4,rust))*.5);
  vec3 prim=vec3(.36,.365,.37)*(.93+.14*n2.g); vec3 c=mix(prim,worn,rk);
  gR=mix(.62+.1*n3.g,mix(.5,.94,rust),rk); gM=.0; gCC=mix(0.,.25*(1.-rust),rk); gB=mix(n3.g*.0003,rust*(.003+.005*n2.g+.0018*n3.r),rk); gK=1.; gFlake=0.;
  vec3 V=normalize(vViewPosition); float fr=1.-abs(dot(V,normalize(vNormal)));
  vec3 nc=uNew; 
  float st=(aa(abs(az-.0)-.17)+aa(abs(az-.225)-.018))*step(.0,uStripe-.5)*(shell?smoothstep(.3,.5,max(nn.y,abs(nn.x))):0.); nc=mix(nc,uStripeC,clamp(st,0.,1.));
  vec3 pearl=mix(nc,nc.brg*.8+vec3(.12,.05,.22),pow(fr,1.6)); nc=mix(nc,pearl,uFin.w);
  nc*=mix(1.,.6+.75*pow(1.-fr,1.5),uFin.x*step(uFin.x,.95)); // flop
  c=mix(c,nc,pk); gM=mix(gM,uFin.x,pk); gR=mix(gR,uFin.y,pk); gCC=mix(gCC,uFin.z,pk); gK*=1.-pk; gFlake=pk*uFin.x*step(uFin.x,.95)*step(.01,uFin.z);
  gE=vec3(0.); float dust=1.;
  if(shell){
    float front=smoothstep(.2,.4,nn.x)*step(uEnds.y-.45,x), back=smoothstep(.2,.4,-nn.x)*step(x,uEnds.x+.3);
    vec2 f=vec2(az,y); float blk=0.;
    blk=max(blk,aa(y-(uArch.z-.06-.05*step(.01,uClad)))*step(part,.5)*(1.-front)*.0+aa(y-(mix(.29,.44,step(.01,uClad))))*step(part,.5));
    blk=max(blk,uClad>0.?aa(ar-uClad)*step(part,.6):0.);
    blk=max(blk,uTrim.y>0.?aa(abs(y-(uTrim.x+uTrim.y)*.5)-(uTrim.y-uTrim.x)*.5)*step(.0,abs(x)-1.72)*step(part,.6):0.);
    // side glass, windscreens
    float A=max(max(S+.035-y,y-(T-.07)),max(x-uWin.x,uWin.z-x)), side=max(A,.025-abs(x-uWin.y));
    float w1=max(max(az-(R-.075),(1.7-part)*.1),max(x-uWs.x,uWs.y-x)), w2=max(max(az-(R-.075),(1.7-part)*.1),max(x-uWs.z,uWs.w-x));
    float glass=max(aa(side),max(aa(w1),aa(w2))), rub=max(aa(A-.022),max(aa(w1-.028),aa(w2-.028)));
    // seams
    float hx=min(min(length(vec2(x-uHood.x,0.)),9.),9.); 
    float seam=uDoor.w>.5?0.:aa(abs(dh)-.0035)*step(1.5,part);
    vec2 dc=vec2((uDoor.x+uDoor.y)*.5,(S+uDoor.z)*.5); float dr=bx(vec2(x,y),dc,vec2((uDoor.x-uDoor.y)*.5,(S-uDoor.z)*.5),.07);
    seam=max(seam,aa(abs(dr)-.0035)*step(part,.4)*step(.4,abs(nn.z)));
    float tr=abs(x-(uWs.w-.03)); seam=max(seam,(1.-front)*aa(tr-.003)*step(1.5,part)*step(az,R-.05));
    float handle=aa(bx(vec2(x,y),vec2(uDoor.y+.13,S-.085),vec2(.075,.014),.012))*step(part,.4);
    // front face
    float gd=uGr.x>0.?bx(f,vec2(0.,uGr.y),vec2(uGr.x,uGr.z),.02):1.; float ld=bx(f,vec2(0.,uLo.y),vec2(uLo.x-(y-uLo.y)*.5,uLo.z),.03);
    float grille=max(aa(gd),aa(ld))*front;
    float mesh=smoothstep(.25,.6,abs(sin(y*150.)))*mix(1.,smoothstep(.2,.6,abs(sin(az*110.))),aa(ld));
    vec2 hp=f; hp.y-=(az-uHL.x)*uHl2.x; float hd=bx(hp,uHL.xy,uHL.zw,uHl2.y>.5?min(uHL.w,.03):.015)+(front>.0?0.:1.);
    float hl=aa(hd)*step(.1,front);
    float td=bx(f,uTL.xy,uTL.zw,.018); float tl=aa(td)*step(.1,back);
    if(back>.0&&uHl2.z>3.5) tl=max(tl,0.);
    c=mix(c,vec3(.018),blk); gR=mix(gR,.55,blk); gM=mix(gM,0.,blk); gCC=mix(gCC,0.,blk); gFlake*=1.-blk; 
    c=mix(c,vec3(.012),max(rub,max(seam,handle))); float dk=max(rub,seam); gR=mix(gR,.5,dk); gCC*=1.-dk; gM*=1.-dk; gFlake*=1.-dk; gK*=1.-dk;
    c=mix(c,vec3(.006,.008,.01),glass); gR=mix(gR,.05,glass); gM=mix(gM,.0,glass); gCC=mix(gCC,1.,glass); gK*=1.-glass;
    c=mix(c,vec3(.03)*mesh,grille); gR=mix(gR,.5,grille); gCC*=1.-grille; gM=mix(gM,.4,grille); gFlake*=1.-grille;
    float oldL=mix(1.,.35,vM.x);
    if(hl>0.){ vec3 lc; vec3 le;
      if(uHl2.y<.5){ float r1=length(vec2(abs(az-uHL.x)-uHL.z*.5,y-uHL.y)); float rr=uHL.w*.92; float in1=aa(r1-rr); lc=mix(vec3(.02),vec3(.75),in1); lc*=.65+.35*sin(az*220.)*in1; le=vec3(1.,.93,.8)*in1*(.25+2.5*smoothstep(rr,0.,r1)); }
      else { float seg=smoothstep(.75,.95,abs(sin((az-uHL.x)*38.))); lc=mix(vec3(.05),vec3(.5),smoothstep(.0,-.01,hd)*.4+seg*.2); float drl=smoothstep(.012,.0,abs(hd+.012)); float pj=smoothstep(.026,.012,length(vec2(abs(az-uHL.x)-uHL.z*.45,(hp.y-uHL.y)*1.0))); le=vec3(.92,.97,1.)*(drl*1.6+pj*4.); lc+=pj*.5; }
      c=mix(c,lc,hl); gR=mix(gR,.06,hl); gM=mix(gM,.3,hl); gCC=mix(gCC,1.,hl); gE+=le*hl*uLit*oldL; gFlake*=1.-hl; gK*=1.-hl; }
    if(tl>0.){ float rib=uHl2.z>2.5?1.:.55+.45*smoothstep(-.3,.5,sin(az*90.)); float inn=uHl2.z<1.5&&y<uTL.y-.015?0.:1.;
      vec3 tc=mix(vec3(.55,.3,.1),vec3(.42,.004,.008),inn); if(uHl2.z>1.5&&uHl2.z<2.5) tc=az<uTL.x-.09?vec3(.6):(az>uTL.x+.1?vec3(.6,.2,.02):tc);
      c=mix(c,tc,tl); gR=mix(gR,.1,tl); gM*=1.-tl; gCC=mix(gCC,1.,tl); gFlake*=1.-tl; gK*=1.-tl; gE+=vec3(1.,.02,.02)*rib*inn*tl*(uLit*(uHl2.z>2.5?2.4:.8)+uBrake*4.)*oldL; }
  }
  // grime then foam on top of everything
  float dk=smoothstep(.02,.6,vM.x*(1.1+low*.7)*(.2+n1.r*.55+n2.g*.55)-.22)*.8; vec3 dc2=mix(vec3(.11,.085,.06),vec3(.25,.2,.145),n2.r);
  c=mix(c,dc2,dk); gR=mix(gR,.95,dk); gCC*=1.-dk; gM*=1.-dk; gE*=1.-dk*.7; gFlake*=1.-dk;
  float fk=smoothstep(.25,.5,vM.y+(n3.r-.5)*.5*step(.02,vM.y)); if(fk>0.){ float bub=smoothstep(.0,.55,n3.b); c=mix(c,mix(vec3(.62,.72,.78),vec3(.95),bub),fk*.94); gR=mix(gR,.35,fk); gM*=1.-fk; gCC*=1.-fk; gE*=1.-fk; gFlake*=1.-fk; gB=mix(gB,bub*.004+n2.g*.02,fk); gK=max(gK,fk); }
  if(!gl_FrontFacing){ c=vec3(.015); gE=vec3(0.); gM=0.; gCC=0.; gR=.9; gB=0.; gFlake=0.; }
  diffuseColor.rgb=c; }`;
function bodyMaterial(U, hood) {
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: .03, side: THREE.DoubleSide, envMapIntensity: 1.1 });
  if (hood) m.defines.HOOD = 1;
  return patch(m, {
    key: 'body' + (hood ? 'H' : ''), uniforms: U,
    vHead: 'attribute vec4 aI,aM; varying vec3 vP,vNo; varying vec4 vI,vM;',
    vMain: 'vP=position; vNo=objectNormal; vI=aI; vM=aM; transformed+=objectNormal*smoothstep(.2,.8,aM.y)*.028;',
    fHead: BODY_GLSL, color: BODY_COLOR, rough: 'roughnessFactor=gR;', metal: 'metalnessFactor=gM;', emis: 'totalEmissiveRadiance+=gE;',
    normal: `if(gK>.01) normal=normalize(mix(normal,bumpN(normal,gB),gK));
      if(gFlake>0.){ vec3 fk=texture2D(uNoise,(abs(vNo.y)>.6?vP.xz:(abs(vNo.z)>.5?vP.xy:vP.yz))*9.).agb-.5; normal=normalize(normal+fk*vec3(.3,.16,.16)*gFlake*smoothstep(14.,3.,length(vViewPosition))); }`,
    lights: 'material.clearcoat=gCC;'
  });
}

/* ---------- wheels ---------- */
const RIMS = { acero: { n: 'Acero', c: 0 }, malla: { n: 'Malla', c: 900 }, ye: { n: 'Ye forjada', c: 1500 }, estrella: { n: 'Estrella', c: 1900 }, turbina: { n: 'Turbina', c: 2300 } };
const _rims = {};
function rimGeo(kind) {
  if (_rims[kind]) return _rims[kind]; const b = new Builder(), H = '#fff';
  const lathe = (pts, c) => b.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 44), c, 0, 0, 0, Math.PI / 2);
  const deep = kind == 'malla';
  lathe([[.86, -.3], [.88, .1], [deep ? .84 : .93, .16], [.96, .3], [1, .33], [1.03, .3], [1.02, .2]], H);
  const bar = (r0, a0, r1, a1, w, z0, z1, dp = .1, w1 = w) => {
    const x0 = r0 * Math.cos(a0), y0 = r0 * Math.sin(a0), x1 = r1 * Math.cos(a1), y1 = r1 * Math.sin(a1), L = Math.hypot(x1 - x0, y1 - y0);
    const g = new THREE.BoxGeometry(L, 1, dp), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const e = P.getX(i) > 0, top = P.getZ(i) > 0 ? .7 : 1; P.setY(i, Math.sign(P.getY(i)) * (e ? w1 : w) * .5 * top); P.setZ(i, P.getZ(i) + (e ? z1 : z0)); }
    g.computeVertexNormals(); b.add(g, H, (x0 + x1) / 2, (y0 + y1) / 2, 0, 0, 0, Math.atan2(y1 - y0, x1 - x0));
  };
  const T = Math.PI * 2;
  if (kind == 'acero') { lathe([[.2, .1], [.45, .2], [.62, .1], [.88, .06]], H); for (let i = 0; i < 12; i++) b.cyl(.055, .055, .05, '#0a0a0a', .74 * Math.cos(i * T / 12), .74 * Math.sin(i * T / 12), .09, Math.PI / 2); }
  if (kind == 'malla') for (let i = 0; i < 16; i++) for (const s of [1, -1]) bar(.22, i * T / 16, .87, i * T / 16 + s * T / 16 * 1.5, .055, .16, .12, .07);
  if (kind == 'ye') for (let i = 0; i < 7; i++) { const a = i * T / 7; bar(.12, a, .52, a, .15, .2, .2, .12, .12); for (const s of [1, -1]) bar(.48, a, .94, a + s * .22, .1, .2, .26, .12, .075); }
  if (kind == 'estrella') for (let i = 0; i < 10; i++) { const a = i * T / 10; bar(.18, a, .95, a + .16, .085, .16, .26, .1, .06); bar(.18, a, .95, a - .16, .085, .16, .26, .1, .06); }
  if (kind == 'turbina') for (let i = 0; i < 18; i++) { const a = i * T / 18; bar(.2, a, .55, a + .16, .06, .2, .24, .16, .1); bar(.53, a + .15, .95, a + .42, .1, .24, .22, .16, .13); }
  b.cyl(.2, .24, .16, H, 0, 0, .16, Math.PI / 2, 0, 0, 24); b.cyl(.09, .09, .02, '#111', 0, 0, .25, Math.PI / 2, 0, 0, 6);
  for (let i = 0; i < 5; i++) b.cyl(.025, .025, .04, '#333', .155 * Math.cos(i * T / 5), .155 * Math.sin(i * T / 5), .25, Math.PI / 2, 0, 0, 6);
  return _rims[kind] = b.geo();
}
const tireMat = patch(new THREE.MeshStandardMaterial({ color: '#141416', roughness: .85, side: THREE.DoubleSide }), { key: 'tire', uniforms: {}, vHead: 'varying vec3 vT;', vMain: 'vT=position;', fHead: 'varying vec3 vT;' + BUMP, normal: 'float rr=length(vT.xy); float an=atan(vT.y,vT.x); float tw=smoothstep(.985,.99,rr); normal=bumpN(normal,tw*.0016*(smoothstep(.3,.5,abs(sin(an*42.+vT.z*9.)))+smoothstep(.2,.3,abs(sin(vT.z*17.))))+(1.-tw)*.002*smoothstep(.0,.3,sin(rr*120.)));' });
const discMat = new THREE.MeshStandardMaterial({ color: '#8d9196', metalness: 1, roughness: .35 }), calMat = new THREE.MeshStandardMaterial({ color: '#c5161d', roughness: .35 }), darkMat = new THREE.MeshStandardMaterial({ color: '#08090a', roughness: .95, side: THREE.DoubleSide }), exhMat = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 1, roughness: .18, side: THREE.DoubleSide });
const tireG = (() => { const g = new THREE.LatheGeometry([[.7, -.28], [.76, -.33], [.92, -.34], [.985, -.29], [1, -.22], [1, .22], [.985, .29], [.92, .34], [.76, .33], [.7, .28]].map(p => new THREE.Vector2(...p)), 52); g.rotateX(Math.PI / 2); return g; })();

/* ---------- engines: three builds, same bay ---------- */
const ENG = { orig: { n: 'Original reconstruido', c: 0, p: 1, d: 'Vuelve a la vida' }, turbo: { n: 'Turbo 16V', c: 2400, p: 1.35, d: '+35 % potencia' }, v8: { n: 'V8 5.0', c: 5600, p: 1.75, d: '+75 % potencia' } };
const engMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .55, roughness: .42, side: THREE.DoubleSide }), { key: 'eng', uniforms: {}, fHead: BUMP, color: 'float en=texture2D(uNoise,vW.xz*2.+vW.y).g; diffuseColor.rgb*=.75+.5*en;', rough: 'roughnessFactor+=(en-.5)*.35;' });
function engineMesh(kind) {
  const b = new Builder(), al = '#aeb4ba', bk = '#17181a';
  const v = kind == 'v8', old = kind == 'viejo'; const A = old ? '#4a2413' : al, C = old ? '#5a2c17' : kind == 'turbo' ? '#b3121b' : v ? '#1b1c1f' : '#d06b12';
  b.box(.5, .26, .3, old ? '#33190e' : '#3b3e42', 0, .13, 0).box(.42, .1, .24, bk, 0, -.03, 0);
  b.cyl(.08, .08, .05, A, .29, .1, 0, 0, 0, Math.PI / 2).cyl(.05, .05, .05, A, .29, .24, .1, 0, 0, Math.PI / 2).cyl(.045, .045, .05, A, .29, .22, -.11, 0, 0, Math.PI / 2);
  b.add(new THREE.TorusGeometry(.1, .012, 6, 24), bk, .3, .18, 0, 0, Math.PI / 2);
  if (v) {
    for (const s of [1, -1]) { b.box(.48, .1, .15, '#d8dce0', 0, .3, s * .17, s * .7).box(.46, .05, .12, C, 0, .36, s * .215, s * .7); for (let i = 0; i < 4; i++) { b.cyl(.013, .013, .06, '#d1131b', -.18 + i * .12, .4, s * .235, s * .7); b.tube([[-.18 + i * .12, .26, s * .22], [-.18 + i * .12, .2, s * .33], [-.12 + i * .08, .08, s * .36]], .021, '#b98a5a', 8); } }
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) b.tube([[-.18 + i * .12, .33, s * .1], [-.18 + i * .12, .46, s * .06], [-.18 + i * .12, .47, -s * .04]], .03, al, 8);
    b.box(.44, .05, .16, '#c51a20', 0, .5, 0).cyl(.09, .09, .07, bk, .0, .56, 0); for (let i = 0; i < 9; i++) b.box(.012, .012, .15, '#f0f0f0', -.18 + i * .045, .53, 0);
  } else {
    b.box(.48, .1, .18, A, 0, .31, 0).box(.46, .06, .16, C, 0, .39, 0); for (let i = 0; i < 6; i++) b.box(.012, .02, .15, A, -.2 + i * .08, .425, 0);
    b.cyl(.03, .03, .025, bk, .14, .43, .03);
    for (let i = 0; i < 4; i++) { b.tube([[-.17 + i * .115, .33, -.08], [-.17 + i * .115, .37, -.2], [-.17 + i * .115, .26, -.27]], .026, A, 8); b.tube([[-.17 + i * .115, .28, .08], [-.17 + i * .115, .25, .2], [-.02 + i * .03, .17, .25]], .021, old ? '#4b2412' : '#b98a5a', 8); }
    b.cyl(.05, .05, .46, A, 0, .26, -.29, 0, 0, Math.PI / 2);
    if (kind == 'turbo') { b.add(new THREE.TorusGeometry(.075, .042, 12, 28), '#d7dbdf', .14, .24, .33).cyl(.05, .085, .1, '#d7dbdf', .14, .24, .4, Math.PI / 2).add(new THREE.TorusGeometry(.06, .04, 12, 24), '#8a5c3c', .14, .24, .22); for (let i = 0; i < 8; i++) b.box(.008, .05, .02, '#eee', .14 + .03 * Math.cos(i * .785), .24 + .03 * Math.sin(i * .785), .45, 0, 0, i * .785 - 1.57); b.tube([[.14, .34, .34], [.3, .42, .3], [.38, .4, 0], [.3, .4, -.24], [.2, .28, -.3]], .036, '#d7dbdf', 26); }
    else b.cyl(.13, .13, .07, old ? '#3a2015' : '#22252a', -.05, .5, -.13);
  }
  const m = b.mesh(engMat); if (old) { m.material = engMat.clone(); m.material.metalness = .1; m.material.roughness = .9; m.material.onBeforeCompile = engMat.onBeforeCompile; m.material.customProgramCacheKey = engMat.customProgramCacheKey; } return m;
}
const plateTex = canvasTex(256, 64, (g, w, h) => { g.fillStyle = '#eceff0'; g.fillRect(0, 0, w, h); g.fillStyle = '#a5391c'; g.fillRect(0, 0, 26, h); g.fillStyle = '#16181a'; g.font = '800 50px "Sofia Sans Extra Condensed",Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ÓXIDO 7', 142, 35); });
const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: .4 });

/* ---------- car object ---------- */
class Car {
  constructor(data) {
    this.data = data; const d = this.d = CARS[data.type], f = this.f = shape(data.type), g0 = bodyGeo(data.type);
    const g = this.geo = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'aI']) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index);
    const n = g0.attributes.position.count; this.mask = new THREE.BufferAttribute(new Float32Array(n * 4), 4); this.mask.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aM', this.mask); g.boundingSphere = g0.boundingSphere;
    const c4 = (...a) => ({ value: new THREE.Vector4(...a) }), c3 = a => ({ value: new V3(...a) }), c2 = a => ({ value: new THREE.Vector2(...a) }), col = c => ({ value: new THREE.Color(c) });
    const [hx, hy, hw, hh, hs, ht] = d.hl, [tx, ty, tw, th, tt] = d.tl;
    this.U = { uWs: c4(...d.ws), uDoor: c4(d.door[0], d.door[1], f.B(0) + .1, 0), uHL: c4(hx, hy, hw, hh), uHl2: c4(hs, ht, tt, 0), uTL: c4(tx, ty, tw, th), uWin: c3(d.win), uGr: c3(d.gr), uLo: c3(d.lo), uArch: c4(d.ax[0], d.ax[1], d.rw + .015, d.ra), uHood: c2(d.hood), uTrim: c2(d.trim), uEnds: c2(d.x), uClad: { value: d.clad }, uStripe: { value: 0 }, uLit: { value: 0 }, uBrake: { value: 0 }, uSeed: { value: (data.id * .137) % 1 }, uOld: col(data.old), uNew: col(data.color || '#5fc9c0'), uStripeC: col('#f4f6f5'), uFin: c4(0, .3, 1, 0) };
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.shell = new THREE.Mesh(g, bodyMaterial(this.U)); this.shell.castShadow = this.shell.receiveShadow = true; this.body.add(this.shell);
    this.hood = new THREE.Group(); const hy0 = f.T(d.hood[1]); this.hood.position.set(d.hood[1], hy0, 0); const hm = this.hoodM = new THREE.Mesh(g, bodyMaterial(this.U, true)); hm.position.set(-d.hood[1], -hy0, 0); this.hood.add(hm); this.body.add(this.hood);
    this.proxy = new THREE.Mesh(bodyGeo(data.type, 26, .4), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); this.proxy.visible = false; this.body.add(this.proxy);
    // liners, arch lips, exhaust, plates
    const liner = new Builder(), W = f.W(0);
    for (const a of d.ax) for (const s of [1, -1]) {
      liner.add(new THREE.CylinderGeometry(d.ra, d.ra, .42, 26, 1, true, Math.PI / 2 - .2, Math.PI + .4), '#08090a', a, d.rw + .015, s * (W - .27), Math.PI / 2).add(new THREE.CircleGeometry(d.ra, 26, -.2, Math.PI + .4), '#08090a', a, d.rw + .015, s * (W - .47));
      const pos = [], idx = [], N = 30; for (let i = 0; i <= N; i++) { const t = lerp(-.25, Math.PI + .25, i / N), x = a + Math.cos(t) * (d.ra + .001), y = Math.max(d.rw + .015 + Math.sin(t) * (d.ra + .001), f.B(a) + .01), z = f.sideZ(x, y); pos.push(x, y, s * (z + .002), x, y, s * (z - .09)); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
      const lip = new THREE.BufferGeometry(); lip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lip.setIndex(idx); lip.computeVertexNormals(); liner.add(lip, '#08090a');
    }
    const [h0, h1] = d.hood, hb = Math.min(f.T(h0 - .1), f.T(h1)) - .05, bl = h0 - h1 - .06, bw = Math.min(f.R(h0), f.R(h1)) * 2 - .12, bcx = (h0 + h1) / 2;
    this.bayC = new V3(bcx - .02, Math.max(.24, hb - .5), 0);
    const bay = new Builder(), bot = f.B(1) + .02; bay.box(bl, .02, bw, '#15171a', bcx, bot, 0).box(.02, hb - bot, bw, '#1b1e22', h0 - .05, (hb + bot) / 2, 0).box(.02, hb - bot + .04, bw, '#1b1e22', h1 + .03, (hb + bot) / 2, 0); for (const s of [1, -1]) bay.box(bl, hb - bot, .02, '#1b1e22', bcx, (hb + bot) / 2, s * bw / 2).cyl(.075, .09, .1, '#2b2f34', bcx - .18, hb - .06, s * (bw / 2 - .11)).cyl(.035, .035, .04, '#b9bec4', bcx - .18, hb, s * (bw / 2 - .11));
    bay.box(.05, .26, bw * .7, '#2a2e33', h0 - .12, hb - .18, 0).box(.14, .13, .19, '#101113', h1 + .14, hb - .08, -bw / 2 + .16).box(.1, .1, .12, '#c9cdd0', h1 + .13, hb - .08, bw / 2 - .16); this.bay = bay.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: .2, side: THREE.DoubleSide }), false);
    this.body.add(liner.mesh(darkMat, false), this.bay);
    const ex = new Builder(); for (const s of data.type == 'hatch' || data.type == 'coupe' ? [.42] : [.5, .38, -.38, -.5]) ex.add(new THREE.CylinderGeometry(.036, .036, .2, 18, 1, true), '#fff', d.x[0] + .02, f.B(d.x[0]) + .035, s, 0, 0, Math.PI / 2); this.body.add(ex.mesh(exhMat));
    for (const s of [1, -1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(.42, .105), plateMat); p.position.set(s > 0 ? d.x[1] + d.bulge + .008 : d.x[0] - d.bulge - .008, s > 0 ? Math.min(d.plate[0], d.lo[1] + .02) : d.plate[1], 0); p.rotation.y = s * Math.PI / 2; this.body.add(p); }
    // wheels
    this.rimMat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: .9, roughness: .28, side: THREE.DoubleSide }); this.wheels = [];
    for (const a of d.ax) for (const s of [1, -1]) {
      const w = new THREE.Group(), sp = new THREE.Group(), r = d.rw; w.position.set(a, r, s * (f.W(a) - .1 + d.fl * .6)); if (s < 0) w.rotation.y = Math.PI;
      const tire = new THREE.Mesh(tireG, tireMat); tire.scale.set(r, r, r); const rim = new THREE.Mesh(rimGeo('acero'), this.rimMat); rim.scale.set(r * .74, r * .74, r); sp.add(tire, rim); tire.castShadow = rim.castShadow = true;
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * .52, r * .52, .02, 28), discMat); disc.rotation.x = Math.PI / 2; disc.position.z = -.02; const cal = new THREE.Mesh(new THREE.BoxGeometry(.09, .17, .06), calMat); cal.position.set(-r * .42 * s, .02, -.01);
      w.add(sp, disc, cal); this.root.add(w); this.wheels.push({ g: w, sp, rim, s, a, y0: r, z0: w.position.z });
    }
    // contact shadow + underglow, one shader quad
    this.cs = { uH: { value: new THREE.Vector2((d.x[1] - d.x[0]) / 2, W) }, uG: { value: new THREE.Color(0, 0, 0) }, uA: { value: .85 } };
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(d.x[1] - d.x[0] + 2.4, W * 2 + 2.4), new THREE.ShaderMaterial({ uniforms: this.cs, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 p; void main(){ p=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec2 p; uniform vec2 uH; uniform vec3 uG; uniform float uA; void main(){ vec2 q=abs(p)-uH+.35; float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.35; float a=smoothstep(.45,-.35,d); a*=a*uA; float g=smoothstep(1.1,-.1,d); g*=g; float e=smoothstep(1.2,.8,max(abs(p.x)/(uH.x+1.2),abs(p.y)/(uH.y+1.2))); gl_FragColor=vec4(uG*g*e,a); }' }));
    this.contact.rotation.x = -Math.PI / 2; this.contact.position.y = .008; this.contact.renderOrder = 2; this.root.add(this.contact);
    this.oldEng = null; this.open = 0; this.sync(true); this.initMasks();
  }
  /* reads this.data into uniforms and parts */
  sync() {
    const o = this.data, U = this.U; U.uOld.value.set(o.old); U.uNew.value.set(o.color || '#5fc9c0'); U.uFin.value.set(...FINISH[o.finish || 'solido'].u); U.uStripe.value = o.stripe ? 1 : 0; U.uLit.value = o.steps.engine ? 1 : .0;
    const k = o.steps.wheels || this.previewRim ? o.rim || 'acero' : 'acero'; this.wheels.forEach(w => { w.rim.geometry = rimGeo(k); });
    const fresh = o.steps.wheels || this.previewRim; this.rimMat.color.set(fresh ? o.rimColor || '#dfe4e8' : '#4a2c1c'); this.rimMat.metalness = fresh ? (o.rimColor == '#f4f6f5' ? .1 : .92) : .15; this.rimMat.roughness = fresh ? .24 : .9;
    this.low = fresh ? (o.low || 0) * .055 : 0; const g = o.neon; this.cs.uG.value.set(g || '#000').multiplyScalar(g ? .5 : 0);
    const e = o.steps.engine ? o.eng || 'orig' : 'viejo'; if (this.engKind != e) this.setEngine(e);
  }
  setEngine(kind) { if (this.engine) this.body.remove(this.engine); this.engKind = kind; if (!kind) { this.engine = null; return; } this.engine = engineMesh(kind); this.engine.position.copy(this.bayC); this.engine.scale.setScalar(this.d.rw > .36 ? 1.08 : .92); this.body.add(this.engine); }
  initMasks() {
    const s = this.data.steps, a = this.mask.array, P = this.geo.attributes.position, N = this.geo.attributes.normal, B = this.f.B(0); this.live = [];
    for (let i = 0; i < P.count; i++) { a[i * 4] = s.wash ? 0 : 1; a[i * 4 + 1] = 0; a[i * 4 + 2] = s.sand ? 0 : 1; a[i * 4 + 3] = s.paint ? 1 : 0; if (N.getY(i) > -.35 && P.getY(i) > B + .1) this.live.push(i); }
    this.mask.needsUpdate = true;
  }
  /* brush: ch 0 dirt, 1 foam, 2 rust, 3 paint; moves the mask towards `to` around local point p */
  brush(p, nrm, rad, amt, ch, to) {
    const a = this.mask.array, P = this.geo.attributes.position.array, N = this.geo.attributes.normal.array, r2 = rad * rad;
    for (let i = 0, n = P.length / 3; i < n; i++) {
      const dx = P[i * 3] - p.x, dy = P[i * 3 + 1] - p.y, dz = P[i * 3 + 2] - p.z, d = dx * dx + dy * dy + dz * dz; if (d > r2) continue;
      if (N[i * 3] * nrm.x + N[i * 3 + 1] * nrm.y + N[i * 3 + 2] * nrm.z < -.25) continue; const k = (1 - d / r2) * amt, j = i * 4 + ch;
      a[j] = to > a[j] ? Math.min(to, a[j] + k) : Math.max(to, a[j] - k); if (ch == 1 && to == 0) a[i * 4] = Math.max(0, a[i * 4] - k);
    } this.mask.needsUpdate = true;
  }
  coverage(ch, to) { let c = 0; const a = this.mask.array; for (const i of this.live) if (Math.abs(a[i * 4 + ch] - to) < .45) c++; return c / this.live.length; }
  relax(chs, dt) { let mv = false; const a = this.mask.array; for (const [ch, to] of chs) for (let j = ch; j < a.length; j += 4) if (a[j] != to) { a[j] = Math.abs(a[j] - to) < .01 ? to : damp(a[j], to, 5, dt); mv = true; } this.mask.needsUpdate = true; return mv; }
  update(dt, spin = 0) {
    this.openT = damp(this.openT || 0, this.open, 6, dt); this.hood.rotation.z = this.openT * 1.05; const o = this.openT > .004 ? 1 : 0; this.U.uDoor.value.w = o; this.hood.visible = !!o; this.bay.visible = !!o; if (this.engine) this.engine.visible = !!o || this.engine.userData.fly;
    this.lowT = damp(this.lowT ?? this.low, this.low, 8, dt); if (!this.driving) this.body.position.y = -this.lowT; this.wheels.forEach(w => w.sp.rotation.z -= spin * w.s);
  }
  dispose() { this.root.removeFromParent(); this.geo.dispose(); }
}
