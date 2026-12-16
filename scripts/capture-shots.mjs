// Captures product screenshots for the landing page (public/shots/*.jpg).
// Demo content is injected into an isolated browser profile ONLY for these
// marketing images; it never ships inside the app.
// usage: BASE_URL=http://localhost:3000 node scripts/capture-shots.mjs
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const BASE = process.env.BASE_URL || "http://localhost:3000";
const TZ = "Europe/Madrid";
const now = new Date();
const iso = (d) => d.toISOString();
const day = (offset = 0) => {
  const d = new Date(now.getTime() + offset * 864e5);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
};
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const base = (extra) => ({ id: id(), createdAt: iso(new Date(now - 30 * 864e5)), updatedAt: iso(now), deletedAt: null, ...extra });
const table = (arr) => Object.fromEntries(arr.map((x) => [x.id, x]));
const ck = (t) => ({ id: id(), text: t });

const ny = base({ name: "Nueva York", timezone: "America/New_York", start: "09:30", end: "16:00", days: [1, 2, 3, 4, 5], color: "emerald", reminderMinutes: 15, enabled: true, checklist: [ck("Calendario económico revisado"), ck("Niveles clave marcados"), ck("Riesgo máximo definido"), ck("Plan escrito antes de abrir")], checklistDone: {} });
ny.checklistDone[day()] = [ny.checklist[0].id, ny.checklist[1].id];
const ldn = base({ name: "Londres", timezone: "Europe/London", start: "08:00", end: "16:30", days: [1, 2, 3, 4, 5], color: "cyan", reminderMinutes: 10, enabled: true, checklist: [ck("Rango asiático marcado"), ck("Noticias del día")], checklistDone: {} });
const tky = base({ name: "Tokio", timezone: "Asia/Tokyo", start: "09:00", end: "18:00", days: [1, 2, 3, 4, 5], color: "violet", reminderMinutes: null, enabled: true, checklist: [], checklistDone: {} });

const habit = (title, rate) =>
  base({ title, priority: "medium", category: "Rutina", scope: "daily", dueDate: null, recurrence: { type: "daily" }, completedAt: null, completions: Array.from({ length: 14 }, (_, i) => day(-i)).filter((_, i) => i > 0 && (i * 7) % 10 < rate) });

const tasks = [
  base({ title: "Preparar plan de la sesión de NY", priority: "high", category: "Preparación", scope: "daily", dueDate: day(), recurrence: { type: "none" }, completedAt: iso(now), completions: [] }),
  base({ title: "Revisar operaciones de ayer", priority: "medium", category: "Revisión", scope: "daily", dueDate: day(), recurrence: { type: "none" }, completedAt: null, completions: [] }),
  base({ title: "Leer capítulo de gestión de riesgo", priority: "low", category: "Estudio", scope: "daily", dueDate: day(), recurrence: { type: "none" }, completedAt: null, completions: [] }),
  habit("Meditación 10 min", 8),
  habit("Ejercicio", 6),
  habit("Journaling", 7),
];
tasks[3].completions.push(day());

const state = {
  tasks: table(tasks),
  rules: table([
    base({ text: "Si pierdo dos operaciones seguidas, cierro la plataforma por hoy.", category: "Psicología", favorite: true }),
    base({ text: "Nunca arriesgo más del 1% de la cuenta por operación.", category: "Riesgo", favorite: true }),
    base({ text: "Sólo opero setups de mi plan escrito.", category: "Entrada", favorite: true }),
  ]),
  notes: table([
    base({ content: "Mejor ejecución cuando espero el retesteo. #paciencia #ejecucion", tags: ["paciencia", "ejecucion"] }),
    base({ content: "Volatilidad alta antes del dato de empleo: reducir tamaño. #riesgo", tags: ["riesgo"] }),
  ]),
  sessions: table([ldn, ny, tky]),
  reminders: table([base({ title: "Revisar calendario", time: "08:45", repeat: "weekdays", date: null, enabled: true, lastFiredOn: null }), base({ title: "Cierre y recap", time: "22:30", repeat: "weekdays", date: null, enabled: true, lastFiredOn: null })]),
  goals: table([base({ date: day(), text: "Respetar el stop en todas las operaciones", done: true }), base({ date: day(), text: "Máximo 3 operaciones", done: false })]),
  recaps: table([]),
  settings: { displayName: "Alex", timezone: TZ, theme: "carbon", accent: "blue", notifications: false, widgets: ["next-session", "tasks", "activity", "goals", "rule", "session-clocks", "habits", "notes", "reminders", "companion"].map((id) => ({ id, visible: ["next-session", "tasks", "activity"].includes(id) })), focusMinutes: 25, weekStartsOn: 1, reduceMotion: true, tourDone: true, updatedAt: iso(now) },
  pending: { tasks: [], rules: [], notes: [], sessions: [], reminders: [], goals: [], recaps: [] },
  settingsPending: false,
  onboarded: true,
};
const chat = { state: { messages: [] }, version: 0 };

const browser = await chromium.launch();
async function shot(path, out, vw, vh, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: opts.dpr ?? 1.5, timezoneId: TZ, locale: "es-ES" });
  await ctx.addInitScript(([s, c]) => {
    localStorage.setItem("trading-companion", JSON.stringify({ state: s, version: 2 }));
    localStorage.setItem("trading-companion-chat", JSON.stringify(c));
  }, [state, chat]);
  const page = await ctx.newPage();
  await page.goto(BASE + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(1800);
  if (opts.before) await opts.before(page);
  await page.screenshot({ path: `public/shots/${out}`, type: "jpeg", quality: 82, clip: opts.clip });
  await ctx.close();
}
await shot("/app", "dashboard.jpg", 1600, 1000);
await shot("/app/sessions", "sessions.jpg", 1200, 900);
await shot("/app/focus", "focus.jpg", 1200, 900);
await browser.close();
console.log("shots ok");
