/* Game rules, interface, input, sound and the main loop. */
{
const $ = s => document.querySelector(s), ui = $('#ui'), fmt = n => '$' + Math.round(n).toLocaleString('es-MX');
const KEY = 'oxido-v1', STEPS = ['wash', 'sand', 'engine', 'paint', 'wheels'];
const COLORS = ['#5fc9c0', '#4a1fb8', '#1fae35', '#d5122e', '#f2b01e', '#1d5fd1', '#f4f6f5', '#101214', '#e85d9a', '#e8641b'], RIMC = ['#dfe4e8', '#f4f6f5', '#23262a', '#c99a3c', '#b3121b'], NEON = ['', '#37e0d0', '#ff3b8b', '#6a5bff', '#ffb02e', '#f2f6ff'];
const OLD = ['#a8382a', '#3d7893', '#c99a2e', '#4d7a4a', '#c9c4b4', '#6a4a7a'];
const LOTS = [
  { id: 0, n: 'Cochera del vecino', p: 3500, w: { hatch: 62, coupe: 35, suv: 3 } },
  { id: 1, n: 'Remate del banco', p: 11000, w: { hatch: 15, coupe: 40, suv: 38, gt: 7 } },
  { id: 2, n: 'Nave sellada', p: 27000, w: { coupe: 10, suv: 45, gt: 45 } }];

/* ---------- state ---------- */
let st = { v: 1, money: 9000, rep: 0, nid: 2, cur: 1, snd: 1, tut: 0, best: {}, cars: [{ id: 1, type: 'hatch', old: OLD[0], steps: {} }] };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.v == 1 && Array.isArray(s.cars)) st = { ...st, ...s }; } catch { }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { } };
window.claude?.hot?.snapshot?.(() => st);
const cur = () => st.cars.find(c => c.id == st.cur), done = c => STEPS.filter(k => c.steps[k]).length;
function value(c) { const d = CARS[c.type]; let v = d.base * (.3 + .14 * done(c)); if (c.steps.engine) v += ENG[c.eng || 'orig'].c * 1.45; if (c.steps.paint) v += FINISH[c.finish || 'solido'].c * 1.6 + (c.stripe ? 250 : 0); if (c.steps.wheels) v += RIMS[c.rim || 'acero'].c * 1.5 + (c.neon ? 500 : 0); return v * (1 + Math.min(.2, st.rep * .01)); }

/* ---------- sound: everything is synthesised ---------- */
const SND = (() => {
  let ac, out, eng, spray, buf; const S = {
    start() {
      if (ac) { ac.resume?.(); return; } try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
      out = ac.createGain(); out.gain.value = st.snd ? .55 : 0; out.connect(ac.destination); buf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ac.createBufferSource(); n.buffer = buf; n.loop = true; const f = ac.createBiquadFilter(); f.type = 'bandpass'; const g = ac.createGain(); g.gain.value = 0; n.connect(f).connect(g).connect(out); n.start(); spray = { f, g };
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3; const eg = ac.createGain(); eg.gain.value = 0; const os = [['sawtooth', 1, .3], ['square', .5, .28], ['sawtooth', 1.51, .1]].map(([t, m, v]) => { const o = ac.createOscillator(), q = ac.createGain(); o.type = t; q.gain.value = v; o.connect(q).connect(lp); o.start(); return [o, m]; }); lp.connect(eg).connect(out); eng = { os, lp, eg };
    },
    mute() { if (out) out.gain.value = st.snd ? .55 : 0; },
    engine(rpm, vol, load = 0) { if (!eng) return; const t = ac.currentTime, f = 28 + rpm * 120; eng.os.forEach(([o, m]) => o.frequency.setTargetAtTime(f * m, t, .04)); eng.lp.frequency.setTargetAtTime(160 + rpm * 900 + load * 700, t, .05); eng.eg.gain.setTargetAtTime(vol, t, .06); },
    spray(kind, on) { if (!spray) return; const p = { foam: [900, .22, .6], rinse: [2600, .3, .5], sand: [1500, .34, 4], paint: [5200, .2, .7] }[kind] || [2000, 0, 1]; spray.f.frequency.value = p[0]; spray.f.Q.value = p[2]; spray.g.gain.setTargetAtTime(on ? p[1] : 0, ac.currentTime, .04); },
    tone(f, t = .1, type = 'triangle', v = .25, to = f, at = 0) { if (!ac) return; const n = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(to, n + t); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + t); o.connect(g).connect(out); o.start(n); o.stop(n + t); },
    noise(f, t, v = .4) { if (!ac) return; const n = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = buf; b.type = 'lowpass'; b.frequency.value = f; g.gain.setValueAtTime(v, ac.currentTime); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t); n.connect(b).connect(g).connect(out); n.start(0, Math.random() * .3, t); },
    tap() { S.tone(520, .05, 'square', .06, 380); }, ratchet() { for (let i = 0; i < 5; i++) S.tone(1500, .025, 'square', .09, 900, i * .045); }, clunk() { S.noise(300, .25, .9); S.tone(90, .2, 'sine', .5, 45); }, coin(i = 0) { S.tone(880 * 1.06 ** i, .09, 'sine', .18); S.tone(1320 * 1.06 ** i, .16, 'sine', .16, 1320 * 1.06 ** i, .05); }, win() { [523, 659, 784, 1047].forEach((f, i) => S.tone(f, .28, 'triangle', .2, f, i * .09)); }, horn() { S.tone(330, .4, 'square', .1); S.tone(415, .4, 'square', .1); }
  }; return S;
})();

/* ---------- small helpers ---------- */
let car = null, mode = 'title', tool = null, T = 0; const G = GARAGE, tweens = [];
const tween = (d, f, end) => tweens.push({ t: 0, d, f, end });
const ease = t => 1 - (1 - t) ** 3;
let toastT; function toast(t, bad) { const e = $('#toast'); e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); clearTimeout(toastT); toastT = setTimeout(() => e.className = '', 2100); }
let shown = st.money; function pay(n) { if (st.money < n) { toast('Te faltan ' + fmt(n - st.money), 1); SND.tone(160, .2, 'square', .12, 90); return false; } st.money -= n; save(); return true; }
function earn(n) { st.money += Math.round(n); save(); SND.coin(3); }
const ICON = { wash: '<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>', sand: '<circle cx="12" cy="12" r="8"/><path d="M12 4v4M12 16v4M4 12h4M16 12h4"/><circle cx="12" cy="12" r="2.5"/>', engine: '<path d="M4 10h3l2-3h6v3h3l2 2v5h-3l-2 2H8l-2-2H4zM10 4h5"/>', paint: '<path d="M7 9h7v11H7zM9 9V6h3v3M16 5h.01M19 3h.01M19 7h.01M16 8.500h.01"/>', wheels: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/>', key: '<circle cx="8" cy="12" r="4"/><path d="M12 12h9M18 12v4"/>', cam: '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.500"/>', cars: '<path d="M3 16v-4l3-1 2-4h8l2 4 3 1v4z"/><circle cx="7.500" cy="16.500" r="1.500"/><circle cx="16.500" cy="16.500" r="1.500"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', ok: '<path d="M5 12l5 5 9-10"/>', snd: '<path d="M4 10v4h4l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6"/>', mute: '<path d="M4 10v4h4l5 4V6l-5 4zM17 10l4 4M21 10l-4 4"/>', lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>', gavel: '<path d="M4 20V9l8-5 8 5v11zM7 20v-8h10v8M7 15h10"/>' };
const ic = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const NAMES = { wash: 'Lavar', sand: 'Lijar', engine: 'Motor', paint: 'Pintar', wheels: 'Llantas' };
const sheet = h => { const e = $('#sheet'); e.innerHTML = h; e.hidden = !h; layout(); };
const on = (sel, f) => document.querySelectorAll(sel).forEach(e => e.onclick = ev => { SND.start(); SND.tap(); f(e, ev); });

/* ---------- workshop ---------- */
let yaw = -.62, yawT = -.62, pitch = .17, pitchT = .17, zoom = 1, zoomT = 1, focusX = 0, lookY = .75, sheetH = 0; const cp = new V3(0, 3, 12), ct = new V3(0, .8, 0);
function loadCar(host = G.mount) { car?.dispose(); car = new Car(cur()); host.add(car.root); car.root.position.set(0, 0, 0); car.root.rotation.set(0, 0, 0); }
function garage() {
  mode = 'garage'; tool = null; SND.engine(0, 0); SND.spray('', 0); if (!cur()) st.cur = st.cars[0]?.id; document.body.dataset.mode = 'garage';
  car?.dispose(); car = null; if (cur()) loadCar(); zoomT = 1; yawT = -.62; pitchT = .17; POST.u.lift.value.set(0, .004, .01); POST.u.gain.value.set(1.02, 1, .98); POST.u.speed.value = 0; POST.u.expo.value = 1.5; garageUI();
}
function garageUI() {
  tool = null; $('#bolts').innerHTML = ''; $('#prog').hidden = true; const c = cur(); $('#ttl').textContent = c ? CARS[c.type].name : 'Taller vacío'; $('#back').hidden = true;
  if (!c) return sheet(`<p class="lead">No tienes autos. Ve a la subasta y abre una cochera.</p><div class="row"><button class="big" id="auc">${ic('gavel')}Ir a la subasta</button></div>`), on('#auc', auction);
  const next = STEPS.find(k => !c.steps[k]);
  sheet(`<div class="steps">${STEPS.map(k => `<button data-k="${k}" class="${c.steps[k] ? 'done' : k == next ? 'next' : ''}" ${!c.steps[k] && k != next ? 'aria-disabled="true"' : ''}>${ic(k)}<span>${NAMES[k]}</span>${c.steps[k] ? `<i>${ic('ok')}</i>` : ''}</button>`).join('')}</div>
   <div class="row">${next ? `<button class="big" id="go">${NAMES[next]}</button>` : `<button class="big" id="sell">Vender por ${fmt(value(c))}</button>`}<button class="big alt" id="drv" ${c.steps.engine ? '' : 'aria-disabled="true"'}>${ic('key')}Manejar</button></div>
   <div class="row sm"><button id="mine">${ic('cars')}Autos (${st.cars.length})</button><button id="auc">${ic('gavel')}Subasta</button><button id="pho">${ic('cam')}Foto</button></div>`);
  on('.steps button', e => { const k = e.dataset.k; if (!c.steps[k] && k != next) return toast('Primero: ' + NAMES[next].toLowerCase()); startStep(k); });
  on('#go', () => startStep(next)); on('#sell', sell); on('#drv', () => c.steps.engine ? routes() : toast('Sin motor no arranca')); on('#mine', mine); on('#auc', auction); on('#pho', photo);
}
function header(t, back = garageUI) { $('#ttl').textContent = t; $('#back').hidden = false; $('#back').onclick = () => { SND.tap(); SND.spray('', 0); back(); }; }
function startStep(k) {
  const c = cur(); if ((k == 'wash' || k == 'sand') && c.steps[k]) return toast('Ya está listo');
  ({ wash: () => brush('foam'), sand: () => brush('sand'), engine: engineStep, paint: paintStep, wheels: wheelStep })[k]();
}
const TOOLS = { foam: { t: 'Cubre el auto de espuma', ch: 1, to: 1, r: .62, a: 5 }, rinse: { t: 'Enjuaga la espuma', ch: 1, to: 0, r: .58, a: 6 }, sand: { t: 'Lija el óxido hasta el metal', ch: 2, to: 0, r: .5, a: 5 }, paint: { t: 'Pinta toda la carrocería', ch: 3, to: 1, r: .52, a: 4.2 } };
let finishing = false;
function brush(k) { tool = k; finishing = false; header(TOOLS[k].t, () => { car.initMasks(); car.sync(); garageUI(); }); $('#prog').hidden = false; setProg(0); if (k != 'paint') sheet(`<p class="hint">Desliza sobre el auto. Desliza fuera para girarlo.</p>`); if (!st.tut) { st.tut = 1; $('#hand').hidden = false; setTimeout(() => $('#hand').hidden = true, 3200); } }
const setProg = v => { $('#prog i').style.width = v * 100 + '%'; $('#prog b').textContent = Math.floor(v * 100) + ' %'; };
function brushDone() {
  finishing = true; const k = tool; SND.spray('', 0); SND.win(); const c = cur();
  setTimeout(() => {
    if (tool != k) return; if (k == 'foam') return brush('rinse');
    if (k == 'paint') { c.steps.paint = 1; c.old = c.color; } else c.steps[k == 'rinse' ? 'wash' : 'sand'] = 1; save(); sparkle(); toast({ rinse: 'Limpio. Ahora se ve el óxido', sand: 'Listo para pintura', paint: 'Quedó de agencia' }[k]); garageUI();
  }, 900);
}
function sparkle() { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.3, r = 1 + Math.random() * 1.4; G.fx.emit(Math.cos(a) * r, .4 + Math.random() * 1.2, Math.sin(a) * r, 0, .6 + Math.random(), 0, '#ffe9b0', { size: .035, life: .8 + Math.random() * .6, grav: -.2, add: 1, hdr: 6, drag: 1 }); } }
const opts = (list, id, sel, f) => `<div class="opts" id="${id}">${list.map(f).join('')}</div>`;
const sw = (cs, id, sel) => `<div class="sw" id="${id}">${cs.map(c => `<button aria-label="${c ? 'Color ' + c : 'Sin luz'}" data-c="${c}" class="${c == sel ? 'on' : ''} ${c ? '' : 'none'}" style="--c:${c || 'transparent'}"></button>`).join('')}</div>`;
function paintStep() {
  const c = cur(), prev = { color: c.color, finish: c.finish, stripe: c.stripe }; let p = { color: c.color || COLORS[0], finish: c.finish || 'solido', stripe: c.stripe || 0 };
  const cost = () => FINISH[p.finish].c + (p.stripe && !prev.stripe ? 150 : 0); header('Elige la pintura', () => { Object.assign(c, prev); car.initMasks(); car.sync(); garageUI(); });
  const prevw = () => { Object.assign(c, p); car.sync(); const a = car.mask.array; for (let i = 3; i < a.length; i += 4) a[i] = 1; car.mask.needsUpdate = true; };
  const draw = () => { sheet(sw(COLORS, 'col', p.color) + opts(Object.entries(FINISH), 'fin', 0, ([k, f]) => `<button data-k="${k}" class="${k == p.finish ? 'on' : ''}"><span>${f.n}</span><small>${f.c ? fmt(f.c) : 'Gratis'}</small></button>`) + `<div class="row"><button class="big alt" id="str" aria-pressed="${!!p.stripe}">Franja ${p.stripe ? 'sí' : 'no'}</button><button class="big" id="ok">Pintar ${cost() ? fmt(cost()) : 'gratis'}</button></div>`);
    on('#col button', e => { p.color = e.dataset.c; prevw(); draw(); }); on('#fin button', e => { p.finish = e.dataset.k; prevw(); draw(); }); on('#str', () => { p.stripe = p.stripe ? 0 : 1; prevw(); draw(); });
    on('#ok', () => { if (!pay(cost())) return; c.steps.paint = 0; save(); const a = car.mask.array; for (let i = 3; i < a.length; i += 4) a[i] = 0; car.mask.needsUpdate = true; brush('paint'); sheet(`<p class="hint">Rocía sobre el auto. Desliza fuera para girarlo.</p>`); }); };
  prevw(); draw();
}
function wheelStep() {
  const c = cur(), prev = { rim: c.rim, rimColor: c.rimColor, low: c.low, neon: c.neon }, had = c.steps.wheels; let p = { rim: c.rim || 'malla', rimColor: c.rimColor || RIMC[0], low: c.low ?? .5, neon: c.neon || '' };
  const cost = () => (had && p.rim == prev.rim ? 0 : RIMS[p.rim].c) + (p.neon && !prev.neon ? 350 : 0); header('Llantas y suspensión', () => { Object.assign(c, prev); car.previewRim = 0; car.sync(); garageUI(); }); yawT = -.3; zoomT = .86;
  const app = spin => { Object.assign(c, p); car.previewRim = 1; car.sync(); if (spin) { SND.ratchet(); let last = 0; tween(.7, t => { const a = ease(t) * 7; car.wheels.forEach(w => w.sp.rotation.z -= (a - last) * w.s); last = a; }); } };
  const draw = () => { sheet(opts(Object.entries(RIMS), 'rim', 0, ([k, f]) => `<button data-k="${k}" class="${k == p.rim ? 'on' : ''}"><span>${f.n}</span><small>${had && k == prev.rim ? 'Tuyas' : f.c ? fmt(f.c) : 'Gratis'}</small></button>`) + `<div class="two"><label>Color del rin${sw(RIMC, 'rc', p.rimColor)}</label><label>Luz inferior${sw(NEON, 'ne', p.neon)}</label></div><label class="rng" for="low">Altura<input type="range" id="low" min="0" max="1.4" step=".05" value="${1.4 - p.low}"></label><div class="row"><button class="big" id="ok">Montar ${cost() ? fmt(cost()) : 'gratis'}</button></div>`);
    on('#rim button', e => { p.rim = e.dataset.k; app(1); draw(); }); on('#rc button', e => { p.rimColor = e.dataset.c; app(); draw(); }); on('#ne button', e => { p.neon = e.dataset.c; app(); draw(); }); $('#low').oninput = e => { p.low = 1.4 - e.target.value; app(); };
    on('#ok', () => { if (!pay(cost())) return; c.steps.wheels = 1; car.previewRim = 0; car.sync(); save(); SND.clunk(); sparkle(); zoomT = 1; toast('Llantas montadas'); garageUI(); }); }; app(1); draw();
}
/* engine: undo bolts, hoist out, choose, drop in, tighten */
let boltPts = [];
function bolts(txt, cb) {
  const b = car.bayC, w = .3; boltPts = [[.27, .3, w], [.27, .3, -w], [-.29, .3, w], [-.29, .3, -w]].map(p => new V3(b.x + p[0], b.y + p[1], p[2])); let left = 4; sheet(`<p class="hint">${txt}</p>`);
  $('#bolts').innerHTML = boltPts.map((_, i) => `<button aria-label="Tornillo ${i + 1}" data-i="${i}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7.800 4.500v9L12 21l-7.800-4.500v-9z"/></svg></button>`).join('');
  document.querySelectorAll('#bolts button').forEach(e => e.onpointerdown = ev => { ev.preventDefault(); if (e.disabled) return; e.disabled = true; SND.start(); SND.ratchet(); const q = car.body.localToWorld(boltPts[e.dataset.i].clone()); for (let i = 0; i < 14; i++) G.fx.emit(q.x, q.y, q.z, (Math.random() - .5) * 2.4, 1.5 + Math.random() * 2, (Math.random() - .5) * 2.4, '#ffb347', { size: .022, life: .5, add: 1, hdr: 9, grav: 8 }); if (!--left) setTimeout(() => { $('#bolts').innerHTML = ''; cb(); }, 420); });
}
function fly(up, end) { const e = car.engine; e.userData.fly = 1; const b = car.bayC; SND.tone(70, 1, 'sawtooth', .07, 110); tween(1.15, t => { const k = up ? t * t : 1 - ease(t); e.position.set(b.x, b.y + k * 3.4, 0); e.rotation.y = k * 1.2; }, () => { e.userData.fly = 0; end(); }); }
function engineStep() {
  const c = cur(), had = c.steps.engine, prev = c.eng; header('Cambio de motor', () => { if (busy) return; car.open = 0; car.setEngine(null); car.engKind = 0; car.sync(); zoomT = 1; pitchT = .17; garageUI(); }); let busy = false; tool = 'engine'; car.open = 1; yawT = -1.12; pitchT = .72; zoomT = .4; SND.clunk();
  bolts('Toca los 4 tornillos para soltar el motor', () => { busy = true; fly(1, () => { busy = false; car.setEngine(null);
    sheet(`<div class="opts tall" id="en">${Object.entries(ENG).map(([k, e]) => `<button data-k="${k}"><span>${e.n}</span><em>${e.d}</em><small>${had && k == prev ? 'Tuyo' : e.c ? fmt(e.c) : 'Gratis'}</small></button>`).join('')}</div>`); $('#ttl').textContent = 'Elige el motor';
    on('#en button', b => { const k = b.dataset.k; if (!pay(had && k == prev ? 0 : ENG[k].c)) return; $('#back').hidden = true; $('#ttl').textContent = 'Instalando'; sheet(''); car.setEngine(k); fly(0, () => { SND.clunk(); bolts('Aprieta los 4 tornillos', () => { c.eng = k; c.steps.engine = 1; save(); car.open = 0; car.sync(); setTimeout(() => { SND.clunk(); let r = 0; const iv = setInterval(() => { r += .1; SND.engine(.15 + Math.abs(Math.sin(r * 2)) * .7, r > 1.7 ? 0 : .14, 1); for (let i = 0; i < 3; i++) smokeAt(); if (r > 1.8) clearInterval(iv); }, 100); }, 500); zoomT = 1; pitchT = .17; yawT = -.62; sparkle(); toast('¡Arrancó!'); garageUI(); }); }); }); }); });
}
const tmp = new V3(); function smokeAt() { tmp.set(car.d.x[0] - .15, .3, .45); car.root.localToWorld(tmp); (mode == 'drive' ? DRIVE.cur.fx : G.fx).emit(tmp.x, tmp.y, tmp.z, (Math.random() - .5) * .3 - (mode == 'drive' ? 0 : .5), .3, (Math.random() - .5) * .3, '#8a8f94', { size: .12, grow: .5, life: 1.1, grav: -.5, alpha: .22, floor: -99 }); }
function sell() { const c = cur(), v = value(c); header('Vender'); sheet(`<p class="lead">${CARS[c.type].name} restaurado. Un cliente ofrece <b>${fmt(v)}</b> y ganas 1 de reputación.</p><div class="row"><button class="big alt" id="no">Conservar</button><button class="big" id="yes">Vender</button></div>`); on('#no', garageUI); on('#yes', () => { st.cars = st.cars.filter(x => x != c); st.rep++; st.cur = st.cars[0]?.id; earn(v); SND.win(); toast('+' + fmt(v)); garage(); }); }
function mine() { header('Mis autos'); sheet(`<div class="opts cars">${st.cars.map(c => `<button data-id="${c.id}" class="${c.id == st.cur ? 'on' : ''}"><u style="background:${c.steps.paint ? c.color : '#7a4426'}"></u><span>${CARS[c.type].name}</span><em>${done(c)} de 5 pasos</em><small>${fmt(value(c))}</small></button>`).join('')}</div>`); on('.cars button', e => { st.cur = +e.dataset.id; save(); garage(); }); }
function photo() { header('Modo foto', () => { document.body.classList.remove('photo'); tool = null; garageUI(); }); tool = 'photo'; document.body.classList.add('photo'); sheet(''); zoomT = .8; toast('Gira y acerca con los dedos'); }

/* ---------- auction ---------- */
let found = null, camK = 0;
function auction() {
  if (st.cars.length >= 6) return toast('Taller lleno: vende un auto', 1); mode = 'auction'; document.body.dataset.mode = 'auction'; car?.dispose(); car = null; AUCTION.setOpen(0); camK = 0; found = null; header('Subasta de cocheras', garage); POST.u.lift.value.set(.006, 0, .02); POST.u.gain.value.set(1.03, 1, .97); POST.u.expo.value = 1.9;
  const free = !st.cars.length && st.money < LOTS[0].p;
  sheet(`<div class="opts tall lots">${LOTS.map(l => `<button data-i="${l.id}"><span>${l.n}</span><em>${Object.entries(l.w).map(([k, w]) => `${CARS[k].name} ${w} %`).join('<br>')}</em><small>${free && !l.id ? 'Gratis' : fmt(l.p)}</small></button>`).join('')}</div>`);
  on('.lots button', e => { const l = LOTS[e.dataset.i]; if (!pay(free && !l.id ? 0 : l.p)) return; let r = Math.random() * 100, type; for (const [k, w] of Object.entries(l.w)) { type = k; if ((r -= w) < 0) break; }
    found = { id: st.nid++, type, old: OLD[Math.random() * OLD.length | 0], steps: {} }; st.cars.push(found); st.cur = found.id; save(); loadCar(AUCTION.mount); $('#back').hidden = true; $('#ttl').textContent = 'Abriendo…'; sheet(''); SND.clunk();
    for (let i = 0; i < 9; i++) setTimeout(() => SND.noise(700, .12, .3), 300 + i * 210);
    tween(2.6, t => { const k = smooth(.1, 1, t); AUCTION.setOpen(k); camK = k; if (Math.random() < .5) AUCTION.fx.emit((Math.random() - .5) * 5, .1 + k * 2.8, -.7, 0, -.3, .5, '#a08c74', { size: .25, grow: .5, life: 1.2, grav: .3, alpha: .2 }); }, () => { SND.win(); $('#ttl').textContent = CARS[type].name; const d = { ...found, steps: { wash: 1, sand: 1, engine: 1, paint: 1, wheels: 1 } }; sheet(`<p class="lead">Encontraste un <b>${CARS[type].name}</b>. Restaurado vale desde <b>${fmt(value(d))}</b>.</p><div class="row"><button class="big" id="ok">Llevar al taller</button></div>`); on('#ok', garage); }); });
}

/* ---------- 2.5D test drive ---------- */
let D = null; const input = { gas: 0, brake: 0 };
function routes() { header('Elige la ruta'); sheet(`<div class="opts tall">${LEVELS.map((l, i) => `<button data-i="${i}" class="rt" ${st.rep < l.rep ? 'aria-disabled="true"' : ''}><span>${st.rep < l.rep ? ic('lock') : ''}${l.n}</span><em>${l.d}</em><small>${st.rep < l.rep ? `Reputación ${l.rep}` : st.best[l.id] ? 'Récord ' + st.best[l.id].toFixed(1) + ' s' : 'Sin récord'}</small></button>`).join('')}</div>`); on('.rt', e => { const l = LEVELS[e.dataset.i]; if (st.rep < l.rep) return toast(`Vende ${l.rep - st.rep} auto${l.rep - st.rep > 1 ? 's' : ''} más para abrirla`); drive(l); }); }
function drive(L) {
  $('#fade').className = 'on'; SND.horn(); setTimeout(() => {
    mode = 'drive'; document.body.dataset.mode = 'drive'; car?.dispose(); const t = buildTrack(L); car = new Car(cur()); t.mount.add(car.root); car.driving = 1; const c = cur(), d = car.d;
    D = { t, L, x: 4, y: t.h(4) + .02, vx: 0, vy: 0, a: 0, va: 0, time: 0, go: 0, coins: 0, got: new Set(), air: 0, combo: 0, end: 0, crash: 0, pow: d.power * ENG[c.eng || 'orig'].p, wb: d.ax[0] - d.ax[1], mid: (d.ax[0] + d.ax[1]) / 2, c: [0, 0], lvx: 0, low: car.low };
    header(L.n, () => { input.gas = input.brake = 0; garage(); }); sheet(''); POST.u.lift.value.set(...L.grade[0]); POST.u.gain.value.set(...L.grade[1]); POST.u.expo.value = L.night ? 2.1 : 1.8; cp.set(4, t.h(4) + 5, 20); ct.set(6, t.h(4) + 1, 0); $('#fade').className = ''; toast('Mantén presionado el acelerador');
  }, 380);
}
const G9 = 9.8;
function physics(dt) {
  const t = D.t, r = car.d.rw, cg = .42, K = 105, C = 9; let fx = 0, fy = -G9, tq = 0, contact = 0; const ca = Math.cos(D.a), sa = Math.sin(D.a), fin = D.end || D.crash;
  for (let i = 0; i < 2; i++) {
    const lx = i ? -D.wb / 2 : D.wb / 2, ly = r - cg, rx = ca * lx - sa * ly, ry = sa * lx + ca * ly, wx = D.x + rx, wy = D.y + cg + ry, g = t.h(wx), s = (t.h(wx + .15) - t.h(wx - .15)) / .3, nl = Math.hypot(1, s), nx = -s / nl, ny = 1 / nl;
    const pen = (g + r - wy) * ny + G9 / 2 / K; D.c[i] = pen; if (pen <= 0) continue; contact++; const vx = D.vx - D.va * ry, vy = D.vy + D.va * rx, vn = vx * nx + vy * ny, vt = vx * ny - vy * nx;
    let f = K * pen - C * vn + (pen > .17 ? (pen - .17) * 700 : 0); if (f < 0) f = 0; let ft = -vt * .035 - Math.sign(vt) * .12;
    const vmax = 21 + D.pow * 6.5; if (!fin && input.gas) ft += (i ? .66 : .34) * D.pow * 6.2 * clamp(1.15 - vt / vmax, 0, 1); if (input.brake && !fin) ft -= vt > .4 ? 5 : (vt > -6 ? 2.2 : 0); if (fin) ft -= vt * 1.4; ft = clamp(ft, -f * 1.25, f * 1.25 + 1);
    const Fx = nx * f + ny * ft, Fy = ny * f - nx * ft; fx += Fx; fy += Fy; tq += (rx * Fy - ry * Fx) * .8;
  }
  if (!contact) { tq += (input.gas ? 2.3 : 0) - (input.brake ? 2.8 : 0); tq -= D.va * .8; } D.vx += fx * dt; D.vy += fy * dt; D.va += tq * dt; D.va *= 1 - dt * .6; D.x += D.vx * dt; D.y += D.vy * dt; D.a += D.va * dt; return contact;
}
function driveUpdate(dt) {
  const t = D.t, sub = 5; let ct2 = 0; for (let i = 0; i < sub; i++) ct2 = physics(dt / sub); if (D.x < 2 && D.vx < 0) { D.x = 2; D.vx = 0; }
  if (input.gas && !D.go) D.go = 1; if (D.go && !D.end) D.time += dt;
  if (!ct2) D.air += dt; else { if (D.air > .55 && Math.cos(D.a) > .6) { const b = Math.round(D.air * 80); D.coins += b; toast(`Salto ${D.air.toFixed(1)} s  +${fmt(b)}`); SND.coin(6); } if (D.air > .25) { SND.clunk(); for (let i = 0; i < 12; i++) t.fx.emit(D.x + (Math.random() - .5) * 3, t.h(D.x) + .1, .9, (Math.random() - .5) * 3, 1, 1, L2(D.L), { size: .2, grow: .7, life: .7, alpha: .3, grav: .5, floor: -99 }); } D.air = 0; }
  if (!D.crash && !D.end) { const rx = D.x - Math.sin(D.a) * 1.05, ry = D.y + .42 + Math.cos(D.a) * .85; if (ry < t.h(rx) + .05 || Math.cos(D.a) < -.2 && ct2) { D.crash = 1.3; SND.noise(900, .5, .8); toast('Volcaste: +3 s', 1); D.time += 3; } }
  if (D.crash) { D.crash -= dt; if (D.crash <= 0) { D.crash = 0; D.y = t.h(D.x) + .6; D.a = Math.atan((t.h(D.x + 1) - t.h(D.x - 1)) / 2); D.va = D.vy = 0; D.vx = 3; } }
  // coins
  t.coins.forEach((c, i) => { if (D.got.has(i) || Math.abs(c.x - D.x) > 2.4) return; if (Math.abs(c.y - D.y - .7) < 1.15) { D.got.add(i); D.coins += 15; D.combo = T - (D.lc || 0) < .6 ? D.combo + 1 : 0; D.lc = T; SND.coin(D.combo % 8); for (let k = 0; k < 7; k++) t.fx.emit(c.x, c.y, .3, D.vx * .5 + (Math.random() - .5) * 4, Math.random() * 3, Math.random() * 2, '#ffc53d', { size: .06, life: .45, add: 1, hdr: 6, grav: 5, floor: -99 }); } });
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), T * 3), one = new V3(1, 1, 1), z = new V3(0, 0, 0); t.coins.forEach((c, i) => { if (Math.abs(c.x - D.x) < 40) t.coinM.setMatrixAt(i, m.compose(tmp.set(c.x, c.y, c.z), q, D.got.has(i) ? z : one)); }); t.coinM.instanceMatrix.needsUpdate = true;
  // pose
  const R = car.root, cg = .42; R.position.set(D.x - Math.cos(D.a) * D.mid + Math.sin(D.a) * cg, D.y + cg - Math.cos(D.a) * cg - Math.sin(D.a) * D.mid, 0); R.rotation.set(0, 0, D.a); const sag = G9 / 2 / 105;
  D.cv = D.cv || [0, 0]; for (let i = 0; i < 2; i++) D.cv[i] = damp(D.cv[i], clamp(D.c[i] - sag, -.11, .13), 25, dt); car.wheels.forEach((w, i) => w.g.position.y = w.y0 + D.cv[i < 2 ? 0 : 1]);
  const acc = (D.vx - D.lvx) / dt; D.lvx = D.vx; D.ac = damp(D.ac || 0, clamp(acc, -12, 12), 6, dt); car.body.rotation.z = D.ac * .0045; car.body.position.y = -D.low; car.U.uBrake.value = damp(car.U.uBrake.value, input.brake && D.vx > .5 ? 1 : 0, 14, dt); car.contact.visible = ct2 > 0;
  const spin = D.vx / car.d.rw * dt; car.update(dt, spin); const v = Math.abs(D.vx) * 3.6, gear = v < 28 ? 0 : v < 55 ? 28 : v < 88 ? 55 : 88, top = [28, 55, 88, 150][[0, 28, 55, 88].indexOf(gear)]; SND.engine(.16 + .75 * clamp((v - gear) / (top - gear), 0, 1) + (input.gas && !ct2 ? .2 : 0), D.end > 2 ? .03 : .09 + input.gas * .06, input.gas);
  if (input.gas && Math.random() < .35) smokeAt(); if (ct2 && Math.abs(D.vx) > 5 && Math.random() < .5) { const w = D.x - D.wb / 2 - .2; t.fx.emit(w, t.h(w) + .08, .8 * (Math.random() > .5 ? 1 : -1), D.vx * .25, .5 + Math.random(), .3, L2(D.L), { size: .14, grow: .9, life: .8, alpha: D.L.dirt ? .4 : .14, grav: .2, floor: -99 }); }
  // follow
  t.sky.position.copy(camera.position); t.sky.u.uX.value = D.x; t.sky.u.time.value = T; t.key.position.set(D.x + D.L.sp[0], t.h(D.x) + D.L.sp[1], D.L.sp[2]); t.key.target.position.set(D.x, t.h(D.x), 0); if (t.beam.visible) { t.beam.position.set(car.d.x[1] + .1, car.d.hl[1], 0); if (!t.beam.parent) car.body.add(t.beam); }
  const asp = camera.aspect, wide = asp > 1, dist = (wide ? 11.5 : 10 / asp) * (1 + clamp(D.vx, 0, 40) * .006), fx = clamp(D.vx, 0, 30) * (wide ? .11 : .035) + (wide ? 1.4 : .8); const gy = t.h(D.x + 3) * .5 + D.y * .5;
  cp.x = D.x + fx + 1.6; cp.y = damp(cp.y, gy + dist * (wide ? .23 : .19) + .4, 5, dt); cp.z = damp(cp.z, dist, 3, dt); ct.set(D.x + fx, damp(ct.y, gy + (wide ? 1.3 : .75), 6, dt), 0); camera.fov = damp(camera.fov, 36 + clamp(D.vx, 0, 35) * .22, 4, dt); POST.u.speed.value = CALM ? 0 : damp(POST.u.speed.value, clamp((D.vx - 14) / 30, 0, .7), 4, dt);
  if (D.x > D.L.len && !D.end) finish(); if (D.end) D.end += dt;
  $('#spd').textContent = Math.round(v); $('#hud b').textContent = D.time.toFixed(1) + ' s'; $('#hud u').textContent = fmt(D.coins); $('#hud i').style.width = clamp(D.x / D.L.len, 0, 1) * 100 + '%';
}
const L2 = L => L.dirt ? '#8a6a48' : L.night ? '#7078a0' : '#b8aaa0';
function finish() {
  D.end = .01; input.gas = input.brake = 0; SND.win(); const stars = D.time < D.L.len / 22 ? 3 : D.time < D.L.len / 16 ? 2 : 1, bonus = [250, 500, 900][stars - 1] * (1 + LEVELS.indexOf(D.L) * .6), rec = !st.best[D.L.id] || D.time < st.best[D.L.id]; if (rec) st.best[D.L.id] = D.time;
  earn(D.coins + bonus); for (let i = 0; i < 90; i++) D.t.fx.emit(D.L.len + 1, D.y + 4 + Math.random(), (Math.random() - .5) * 6, D.vx * .5 + (Math.random() - .5) * 7, 2 + Math.random() * 4, (Math.random() - .5) * 4, ['#5fc9c0', '#f2b01e', '#e2231a', '#fff'][i % 4], { size: .11, life: 2.2, grav: 4, drag: .8, hdr: 1.4, floor: -99 });
  const L = D.L; setTimeout(() => { if (mode != 'drive') return; $('#back').hidden = true; $('#ttl').textContent = rec ? 'Nuevo récord' : 'Ruta terminada'; sheet(`<div class="stars" aria-label="${stars} de 3 estrellas">${[1, 2, 3].map(i => `<svg viewBox="0 0 24 24" class="${i <= stars ? 'on' : ''}"><path d="M12 2.500l2.900 6.200 6.700.8-5 4.600 1.400 6.700L12 17.400l-6 3.400 1.400-6.700-5-4.600 6.700-.8z"/></svg>`).join('')}</div><p class="lead"><b>${D.time.toFixed(1)} s</b> · monedas ${fmt(D.coins)} · premio ${fmt(bonus)}</p><div class="row"><button class="big alt" id="ag">Repetir</button><button class="big" id="hm">Al taller</button></div>`); on('#ag', () => drive(L)); on('#hm', garage); }, 1100);
}

/* ---------- input ---------- */
const ptr = new Map(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let last = null, painting = false, spinV = 0, idle = 0, pin = 0;
function hit(x, y) { ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, camera); car.proxy.updateWorldMatrix(true, false); const h = ray.intersectObject(car.proxy, false)[0]; return h && { p: car.proxy.worldToLocal(h.point.clone()), n: h.face.normal.clone(), w: h.point }; }
canvas.addEventListener('pointerdown', e => { SND.start(); try { canvas.setPointerCapture(e.pointerId); } catch { } ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); idle = 0; if (mode == 'garage' && ptr.size == 1 && TOOLS[tool] && !finishing && car && hit(e.clientX, e.clientY)) { painting = true; last = { x: e.clientX, y: e.clientY }; } if (ptr.size == 2) { painting = false; const [a, b] = [...ptr.values()]; pin = Math.hypot(a.x - b.x, a.y - b.y); } });
canvas.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (mode != 'garage' || painting) return; if (ptr.size == 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a.x - b.x, a.y - b.y); zoomT = clamp(zoomT * pin / d, .4, 1.25); pin = d; yawT += dx * .004; return; } yawT += dx * .0085; spinV = dx * .0085; pitchT = clamp(pitchT + dy * .003, .04, .85); });
const lift = e => { ptr.delete(e.pointerId); if (!ptr.size) { painting = false; SND.spray('', 0); } }; canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', e => { e.preventDefault(); zoomT = clamp(zoomT * (1 + e.deltaY * .001), .45, 1.25); }, { passive: false });
for (const k of ['gas', 'brake']) { const b = $('#' + k), s = v => e => { e.preventDefault(); SND.start(); if (v) try { b.setPointerCapture(e.pointerId); } catch { } input[k] = v; b.classList.toggle('dn', !!v); }; b.addEventListener('pointerdown', s(1)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, s(0)); }
const keys = { ArrowRight: 'gas', d: 'gas', ArrowLeft: 'brake', a: 'brake' }; addEventListener('keydown', e => { if (keys[e.key]) input[keys[e.key]] = 1; }); addEventListener('keyup', e => { if (keys[e.key]) input[keys[e.key]] = 0; });
document.addEventListener('contextmenu', e => e.preventDefault()); addEventListener('blur', () => { input.gas = input.brake = 0; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { SND.engine(0, 0); SND.spray('', 0); input.gas = input.brake = 0; } });
let meas = 0;
function paintStroke(dt) {
  const o = TOOLS[tool], p = [...ptr.values()][0]; if (!p) return; const L = Math.hypot(p.x - last.x, p.y - last.y), n = clamp(Math.ceil(L / 26), 1, 5); let any = null;
  for (let i = 1; i <= n; i++) { const h = hit(lerp(last.x, p.x, i / n), lerp(last.y, p.y, i / n)); if (h) { car.brush(h.p, h.n, o.r, o.a * dt * Math.max(1, 2.2 / n) * (L > 4 ? 1.8 : 1), o.ch, o.to); any = h; } } last = { x: p.x, y: p.y }; SND.spray(tool, !!any); if (!any) return;
  const w = any.w, s = tool, R = () => Math.random() - .5, sx = p.x / innerWidth - .5; const from = tmp.set(sx * 3, .4, 4.2).lerp(w, .15);
  if (s == 'sand') for (let i = 0; i < 5; i++) G.fx.emit(w.x, w.y, w.z, R() * 5, 1 + Math.random() * 3, 1 + Math.random() * 3, '#ff9a3a', { size: .024, life: .45, add: 1, hdr: 10, grav: 9 }); if (s == 'sand') G.fx.emit(w.x, w.y, w.z, R(), .5, .5, '#7a3a1e', { size: .12, grow: .5, life: .6, alpha: .3, grav: .4 });
  if (s != 'sand') { const col = s == 'paint' ? cur().color : s == 'foam' ? '#f2f8fa' : '#cfe8f4'; for (let i = 0; i < 4; i++) { const q = .2 + Math.random() * .1; G.fx.emit(from.x, from.y, from.z, (w.x - from.x + R() * .3) / q, (w.y - from.y + R() * .3) / q, (w.z - from.z) / q, col, { size: s == 'paint' ? .05 : .045, grow: s == 'paint' ? .9 : .3, life: q, alpha: s == 'paint' ? .3 : .6, grav: 0 }); } G.fx.emit(w.x, w.y, w.z + .05, R() * 1.6, R() + .5, .8, col, { size: .1, grow: s == 'paint' ? .7 : .4, life: .5, alpha: .28, grav: s == 'rinse' ? 6 : 1 }); }
  if ((meas += dt) > .12) { meas = 0; const c = car.coverage(o.ch, o.to); setProg(Math.min(1, c / .9)); if (c >= .9) { painting = false; brushDone(); } }
}

/* ---------- frame ---------- */
let W = 0, H = 0, dpr = 1, slow = 0, frames = 0, lt = 0;
function layout() { sheetH = $('#sheet').hidden ? 0 : $('#sheet').offsetHeight; }
function size() { W = innerWidth; H = innerHeight; renderer.setPixelRatio(1); const w = Math.max(2, W * dpr | 0), h = Math.max(2, H * dpr | 0); renderer.setSize(w, h, false); POST.resize(w, h); camera.aspect = W / H; layout(); for (const f of [G.fx, AUCTION.fx, DRIVE.cur?.fx]) if (f) f.u.h.value = h * 1.6; }
dpr = Math.min(devicePixelRatio || 1, 2); addEventListener('resize', size);
function quality(dt) { if (++frames < 30) return; slow = damp(slow || dt, dt, 1.2, dt); if (frames % 45 == 0 && slow > .0235) { if (dpr > 1.25) dpr = Math.max(1.25, dpr * .85); else if (MIRROR.on && mode == 'garage') MIRROR.on = false; else if (dpr > .7) dpr *= .85; else return; slow = 0; frames = 0; size(); } }
function frame(ms) {
  requestAnimationFrame(frame); const raw = (ms - lt) / 1000, dt = clamp(raw, .001, .04); lt = ms; T += dt; if (raw < .3) quality(raw);
  for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t = Math.min(1, w.t + dt / w.d); w.f(w.t); if (w.t >= 1) { tweens.splice(i, 1); w.end?.(); } }
  if (shown != st.money) { shown = Math.abs(shown - st.money) < 2 ? st.money : damp(shown, st.money, 9, dt); $('#money').textContent = fmt(shown); } renderer.info.reset(); let sc;
  if (mode == 'drive') { driveUpdate(dt); sc = D.t.sc; D.t.fx.u.h.value = H * dpr * 1.6; D.t.fx.update(dt); camera.position.copy(cp); camera.lookAt(ct); POST.u.focus.value = .47; POST.u.tilt.value = .75; }
  else if (mode == 'auction') { sc = AUCTION.sc; AUCTION.fx.update(dt); AUCTION.sky.u.time.value = T; car?.update(dt); const d = clamp(3.1 / (Math.tan(.314) * Math.min(camera.aspect, 1.2)), 8, 19), k = ease(camK); camera.fov = 36; camera.position.set(lerp(-1.6, .4, k), 1.9, lerp(d, d * .62, k)); camera.lookAt(0, lerp(1.7, 1, k) - (sheetH / H) * lerp(2.6, 1.6, k), -1.5 * k); POST.u.focus.value = .55; POST.u.tilt.value = .5; }
  else {
    sc = G.sc; idle += dt; if (painting) paintStroke(dt); else if (!ptr.size) { yawT += spinV; spinV *= Math.exp(-5 * dt); if (!CALM && (mode == 'title' || tool == 'photo' || idle > 9 && !tool)) yawT += dt * .16; }
    yaw = damp(yaw, yawT, 9, dt); pitch = damp(pitch, pitchT, 6, dt); zoom = damp(zoom, zoomT, 5, dt); if (car) { car.root.rotation.y = yaw; car.update(dt); if (finishing) car.relax(tool == 'rinse' ? [[1, 0], [0, 0]] : [[TOOLS[tool]?.ch ?? 1, TOOLS[tool]?.to ?? 0]], dt); }
    camera.fov = 34; const wide = W > 900 || camera.aspect > 1.15, sf = wide && sheetH ? $('#sheet').offsetWidth / W : 0, d = clamp(2.5 / (Math.tan(.2967) * camera.aspect * (1 - sf)), wide ? 7.4 : 6, 18) * zoom, foc = tool == 'engine' && car ? 1 : 0; focusX = damp(focusX, foc, 4, dt); const vis = 2 * d * Math.tan(.2967);
    ct.set(0, lerp(.72, .85, focusX), 0); if (car && focusX > .01) { tmp.copy(car.bayC); car.root.localToWorld(tmp); ct.lerp(tmp, focusX); } if (!wide) ct.y -= sheetH / H * vis * .42;
    const ox = vis * camera.aspect * sf * .5; ct.x += ox; cp.set(ct.x + Math.sin(T * .15) * (CALM ? 0 : .12), ct.y + Math.sin(pitch) * d, ct.z + Math.cos(pitch) * d); if (cp.y < .35) cp.y = .35; camera.position.copy(cp); camera.lookAt(ct); G.sign.material.color.setScalar(Math.sin(T * 41) * Math.sin(T * 1.7) > .93 ? 1.5 : 5); G.fx.update(dt); POST.u.focus.value = .5 + (wide ? 0 : sheetH / H * .3); POST.u.tilt.value = .6;
  }
  camera.updateProjectionMatrix(); camera.updateMatrixWorld(); if (sc == G.sc) MIRROR.render(sc, [G.floor]);
  POST.render(sc, T);
  if ($('#bolts').firstChild && car) document.querySelectorAll('#bolts button').forEach((e, i) => { tmp.copy(boltPts[i]); car.body.localToWorld(tmp).project(camera); e.style.transform = `translate(${(tmp.x + 1) / 2 * W}px,${(1 - tmp.y) / 2 * H}px) translate(-50%,-50%)`; });
}
on('#snd', () => { st.snd = st.snd ? 0 : 1; SND.mute(); save(); $('#snd').innerHTML = ic(st.snd ? 'snd' : 'mute'); $('#snd').setAttribute('aria-pressed', !!st.snd); }); $('#snd').innerHTML = ic(st.snd ? 'snd' : 'mute'); $('#back').innerHTML = ic('x'); $('#money').textContent = fmt(st.money);
on('#play', () => { $('#title').classList.add('off'); setTimeout(() => $('#title').remove(), 600); garage(); });
function boot() { size(); if (cur()) loadCar(); document.body.dataset.mode = 'title'; $('#load').remove(); requestAnimationFrame(t => { lt = t; frame(t); }); }
window.OX = { step: driveUpdate,  get st() { return st; }, get D() { return D; }, get car() { return car; }, get mode() { return mode; }, get tool() { return tool; }, input, get dpr() { return dpr; }, info: renderer.info };
const go = d => { if (d && d.v == 1) st = { ...st, ...d }; Promise.race([document.fonts?.load?.('800 40px "Sofia Sans Extra Condensed"') ?? 0, new Promise(r => setTimeout(r, 1500))]).finally(boot); };
window.claude?.hot?.ready ? window.claude.hot.ready(go) : go();
}
