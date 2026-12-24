"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { CURRENT_UPDATE } from "@/lib/updates";
import { cn } from "@/lib/utils";

interface Step {
  title: string;
  body: string;
  /** data-tour targets, first visible wins (desktop sidebar vs mobile dock) */
  targets: string[];
  /** only for people who use the trading options */
  trading?: boolean;
}

const ALL_STEPS: Step[] = [
  {
    title: "Bienvenido a Penguin Companion",
    body: "Tu centro de control personal: tareas, hábitos, notas, gym, libros y trading en un solo lugar. No da señales ni datos de mercado.",
    targets: [],
  },
  {
    title: "Tu inicio",
    body: "Saludo y el progreso de tu mes, con su pin. Debajo verás tus tareas y la actividad reciente; «Organizar» lo personaliza.",
    targets: ["dashboard"],
  },
  {
    title: "Sesiones",
    body: "Define tus horarios de mercado (el cambio de horario se ajusta solo), recordatorios y el checklist pre-sesión.",
    targets: ["nav-sessions"],
    trading: true,
  },
  {
    title: "Tareas y rutinas",
    body: "Tareas con prioridad y repetición. En Rutinas encontrarás los objetivos del día, tus hábitos y los recordatorios.",
    targets: ["nav-tasks", "nav-routines"],
  },
  {
    title: "Notas y herramientas",
    body: "Notas rápidas con #etiquetas. En Herramientas: Focus Mode, AI Companion y Widget Studio. Puedes repetir este tour desde Configuración.",
    targets: ["nav-tools", "nav-notes", "nav-more"],
  },
];

type Rect = { top: number; left: number; width: number; height: number };
const PAD = 6;

function findTarget(ids: string[]): HTMLElement | null {
  for (const id of ids) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
    }
  }
  return null;
}

export function WelcomeTour() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const done = useAppStore((s) => s.settings.tourDone);
  const setSettings = useAppStore((s) => s.setSettings);
  const active = hydrated && !done && pathname === "/app";
  return active ? <Tour onFinish={() => setSettings({ tourDone: true, seenUpdate: CURRENT_UPDATE })} /> : null;
}

function Tour({ onFinish }: { onFinish: () => void }) {
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const primary = useRef<HTMLButtonElement>(null);
  const trading = useAppStore((s) => s.settings.showTrading);
  const setSettings = useAppStore((s) => s.setSettings);
  const STEPS = useMemo(() => ALL_STEPS.filter((s) => trading || !s.trading), [trading]);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;

  const measure = useCallback(() => {
    setVp({ w: window.innerWidth, h: window.innerHeight });
    const el = step.targets.length ? findTarget(step.targets) : null;
    if (!el) return setRect(null);
    const r = el.getBoundingClientRect();
    // clamp huge targets to the viewport
    const top = Math.max(8, r.top - PAD);
    const bottom = Math.min(window.innerHeight - 8, r.bottom + PAD);
    setRect({ top, left: r.left - PAD, width: r.width + PAD * 2, height: Math.max(0, bottom - top) });
  }, [step]);

  useLayoutEffect(() => {
    const el = step.targets.length ? findTarget(step.targets) : null;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight - 80) el.scrollIntoView({ block: "start", behavior: "auto" });
    }
    const id = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(id);
  }, [step, measure]);

  useEffect(() => {
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFinish();
      if (e.key === "ArrowRight" && !last) setI((x) => x + 1);
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
      window.removeEventListener("keydown", onKey);
    };
  }, [measure, onFinish, last]);

  useEffect(() => primary.current?.focus(), [i]);

  // card placement: beside the sidebar, above the dock, else below/above the target
  const W = Math.min(360, vp.w - 24);
  const pos: React.CSSProperties = {};
  if (!rect) {
    pos.left = (vp.w - W) / 2;
    pos.top = Math.max(24, vp.h / 2 - 130);
  } else if (rect.left + rect.width < 320 && vp.w >= 1024) {
    pos.left = rect.left + rect.width + 16;
    pos.top = Math.min(Math.max(16, rect.top - 24), vp.h - 260);
  } else {
    pos.left = Math.min(Math.max(12, rect.left + rect.width / 2 - W / 2), vp.w - W - 12);
    const below = rect.top + rect.height + 16;
    if (rect.top > vp.h * 0.55) pos.bottom = vp.h - rect.top + 16;
    else if (below < vp.h - 250) pos.top = below;
    else pos.bottom = 16;
  }

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-body">
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none fixed rounded-2xl border border-accent/60 shadow-[0_0_0_9999px_rgb(2_5_12/0.7),0_0_32px_-4px_rgb(var(--accent)/0.7)] transition-all duration-300 ease-out"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        />
      ) : (
        <div aria-hidden className="fixed inset-0 bg-[rgb(2_5_12/0.72)] backdrop-blur-[2px]" />
      )}
      <AnimatePresence mode="wait">
        <motion.div
          key={i}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.2 }}
          className="glass glass-strong fixed p-5"
          style={{ width: W, ...pos }}
        >
          <div className="mb-3 flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-lg border border-accent/30 bg-accent/10 text-accent">
              <Sparkles className="size-3.5" />
            </span>
            <span className="text-[11px] font-medium text-muted tabular-nums">
              {i + 1} de {STEPS.length}
            </span>
            <button type="button" onClick={onFinish} className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-white/5 hover:text-fg">
              Saltar <X className="size-3.5" />
            </button>
          </div>
          <h2 id="tour-title" className="font-display text-lg font-semibold tracking-tight">
            {step.title}
          </h2>
          <p id="tour-body" className="mt-1.5 text-sm leading-relaxed text-fg/75">
            {step.body}
          </p>
          {i === 0 && (
            <label className="mt-4 flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-sm">
              <span className="min-w-0 flex-1">
                Hago trading
                <span className="block text-xs text-muted">Si lo apagas, se ocultan esas opciones. Puedes cambiarlo en Configuración.</span>
              </span>
              <Switch checked={trading} onCheckedChange={(v) => setSettings({ showTrading: v })} aria-label="Hago trading" />
            </label>
          )}
          <div className="mt-5 flex items-center gap-2">
            <div className="flex gap-1.5" aria-hidden>
              {STEPS.map((_, k) => (
                <span key={k} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-5 bg-accent" : "w-1.5 bg-white/15")} />
              ))}
            </div>
            <div className="ml-auto flex gap-2">
              {i > 0 && (
                <Button size="sm" variant="ghost" onClick={() => setI(i - 1)}>
                  <ArrowLeft /> Atrás
                </Button>
              )}
              <Button ref={primary} size="sm" variant="primary" onClick={() => (last ? onFinish() : setI(i + 1))}>
                {last ? "Empezar" : i === 0 ? "Ver recorrido" : "Siguiente"} {!last && <ArrowRight />}
              </Button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
