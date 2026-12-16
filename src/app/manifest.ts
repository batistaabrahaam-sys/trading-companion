import type { MetadataRoute } from "next";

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
    background_color: "#080a0c",
    theme_color: "#080a0c",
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
  };
}
