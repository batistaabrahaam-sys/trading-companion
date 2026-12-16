import type { MetadataRoute } from "next";

/**
 * Windows 11 Widgets Board entries (Microsoft Edge PWA widgets). Rendered by
 * public/sw.js from the snapshot the app caches. Other platforms ignore them.
 */
const WIDGETS = [
  { kind: "session", name: "Sesión de trading", description: "Próxima sesión, hora de inicio y tiempo restante." },
  { kind: "tasks", name: "Tareas de hoy", description: "Tareas pendientes y completadas." },
  { kind: "focus", name: "Focus", description: "Estado del temporizador de Focus Mode." },
  { kind: "rule", name: "Regla del día", description: "Tu regla personal, con opción de cambiarla." },
  { kind: "note", name: "Quick Note", description: "Tu nota guardada y acceso a Quick Notes." },
].map((w) => ({
  name: w.name,
  short_name: w.name,
  description: w.description,
  tag: `tc-${w.kind}`,
  template: "tc-card",
  ms_ac_template: "/widgets/card.json",
  data: `/widgets/data/${w.kind}.json`,
  type: "application/json",
  screenshots: [{ src: `/widgets/shots/${w.kind}.png`, sizes: "600x400", label: w.name }],
  icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }],
  auth: false,
  update: 900,
}));

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trading Companion",
    short_name: "Companion",
    description: "Centro de control personal para traders: sesiones, reglas, tareas, notas y rutinas.",
    id: "/app",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#05080f",
    theme_color: "#05080f",
    categories: ["productivity", "finance"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
    shortcuts: [
      { name: "Focus Mode", url: "/app/focus" },
      { name: "Nueva nota", url: "/app/notes" },
      { name: "Sesiones", url: "/app/sessions" },
    ],
    ...({ widgets: WIDGETS } as object),
  };
}
