"use client";

import { useRef } from "react";
import { BarChart3, BrainCircuit, Clock3, Crosshair, LayoutGrid, ListChecks, NotebookPen, ShieldCheck, StickyNote } from "lucide-react";
import { gsap, useGSAP, MQ } from "@/lib/motion/gsap";

const MODULES = [
  { icon: LayoutGrid, t: "Dashboard", d: "Widgets reorganizables: próxima sesión, prioridades, objetivos, notas y recordatorios.", c: "text-emerald" },
  { icon: Clock3, t: "Session Planner", d: "Horarios por mercado con cuenta regresiva, checklists y horario de verano automático.", c: "text-cyan" },
  { icon: ShieldCheck, t: "Rule Keeper", d: "Biblioteca de reglas con categorías, búsqueda, favoritas y regla del día.", c: "text-violet" },
  { icon: ListChecks, t: "Task Manager", d: "Tareas diarias, semanales y recurrentes con prioridades e historial.", c: "text-orange" },
  { icon: StickyNote, t: "Quick Notes", d: "Captura instantánea con #etiquetas y búsqueda.", c: "text-emerald" },
  { icon: BrainCircuit, t: "AI Companion", d: "Pregunta por tus tareas y reglas, crea checklists y resume tu jornada.", c: "text-cyan" },
  { icon: Crosshair, t: "Focus Mode", d: "Temporizador, checklist y reglas clave. Nada más.", c: "text-violet" },
  { icon: NotebookPen, t: "Session Recap", d: "Cierre diario: hecho, pendiente, notas y reflexión.", c: "text-orange" },
  { icon: BarChart3, t: "Weekly Review", d: "Constancia, cumplimiento y evolución de hábitos.", c: "text-emerald" },
];

export function Modules() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(".mod-head > *", { y: 40, opacity: 0, stagger: 0.1, duration: 1, ease: "expo.out", scrollTrigger: { trigger: ".mod-head", start: "top 80%" } });
        gsap.set(".mod-card", { transformPerspective: 900 });
        gsap.from(".mod-card", {
          y: 70,
          opacity: 0,
          rotateX: 14,
          duration: 1.1,
          ease: "expo.out",
          stagger: { each: 0.07, grid: "auto", from: "start" },
          scrollTrigger: { trigger: ".mod-grid", start: "top 78%" },
        });
      });
      mm.add(MQ.desktop, () => {
        gsap.to(".mod-glow", { yPercent: -30, ease: "none", scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true } });
      });
    },
    { scope: root },
  );
  return (
    <section id="modulos" ref={root} className="relative mx-auto max-w-6xl px-5 py-28 sm:py-36">
      <div className="mod-glow pointer-events-none absolute top-1/3 left-1/2 size-[40rem] -translate-x-1/2 rounded-full bg-accent-2/10 blur-[140px]" aria-hidden />
      <div className="mod-head relative mx-auto max-w-2xl text-center">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-accent uppercase">Nueve módulos, un sistema</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">Todo lo que sostiene tu rutina.</h2>
        <p className="mt-4 text-muted">Cada pieza trabaja con las demás: tus tareas recurrentes son tus hábitos, tus reglas favoritas aparecen en Focus, la IA lee lo que guardas.</p>
      </div>
      <div className="mod-grid relative mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MODULES.map((m) => (
          <article key={m.t} className="mod-card glass group p-6 transition-colors hover:border-white/15">
            <div className={`grid size-11 place-items-center rounded-xl border border-white/8 bg-white/[0.04] ${m.c}`}>
              <m.icon className="size-5" />
            </div>
            <h3 className="mt-5 font-display text-lg font-semibold">{m.t}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{m.d}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
