"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowRight, BellRing, Check, ShieldCheck, Timer } from "lucide-react";
import { gsap, useGSAP, MQ } from "@/lib/motion/gsap";

/** Decorative glass chips — illustrative UI, not user data. */
function Chip({ className, children, speed }: { className: string; children: React.ReactNode; speed: number }) {
  return (
    <div data-speed={speed} className={`hero-chip glass glass-strong pointer-events-none absolute hidden !rounded-2xl p-3.5 will-change-transform md:block ${className}`} aria-hidden>
      {children}
    </div>
  );
}

export function Hero() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      // Intro (runs once, not scroll-bound)
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
        tl.from(".hero-line > span", { yPercent: 115, duration: 1.2, stagger: 0.09 })
          .from(".hero-fade", { y: 18, opacity: 0, duration: 0.9, stagger: 0.08 }, "-=0.8")
          .from(".hero-chip", { opacity: 0, scale: 0.92, y: 30, duration: 1.1, stagger: 0.1 }, "-=0.9");
      });
      // Scroll parallax: each layer moves at its own speed
      mm.add(MQ.desktop, () => {
        const st = { trigger: root.current, start: "top top", end: "bottom top", scrub: true };
        gsap.to(".hero-orb-a", { yPercent: 40, ease: "none", scrollTrigger: st });
        gsap.to(".hero-orb-b", { yPercent: 70, ease: "none", scrollTrigger: st });
        gsap.to(".hero-grid", { yPercent: 18, ease: "none", scrollTrigger: st });
        gsap.utils.toArray<HTMLElement>(".hero-chip").forEach((el) => {
          const speed = Number(el.dataset.speed ?? 1);
          gsap.to(el, { y: -180 * speed, ease: "none", scrollTrigger: st });
        });
        gsap.to(".hero-copy", { yPercent: -18, opacity: 0.15, ease: "none", scrollTrigger: { ...st, end: "80% top" } });
      });
      mm.add(MQ.mobile, () => {
        gsap.to(".hero-orb-a", { yPercent: 25, ease: "none", scrollTrigger: { trigger: root.current, start: "top top", end: "bottom top", scrub: true } });
      });
    },
    { scope: root },
  );

  return (
    <section ref={root} className="relative flex min-h-[100svh] items-center overflow-hidden pt-24 pb-16">
      <div className="hero-orb-a pointer-events-none absolute -top-40 right-[-10%] size-[42rem] rounded-full bg-accent/20 blur-[120px]" aria-hidden />
      <div className="hero-orb-b pointer-events-none absolute bottom-[-20%] left-[-15%] size-[36rem] rounded-full bg-accent-2/12 blur-[120px]" aria-hidden />
      <div className="hero-grid bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" aria-hidden />

      <Chip speed={1.4} className="top-[22%] left-[6%] w-56 lg:left-[8%]">
        <p className="flex items-center gap-1.5 text-[11px] text-muted">
          <Timer className="size-3.5 text-cyan" /> Londres abre en
        </p>
        <p className="mt-1 font-mono text-2xl font-semibold text-cyan">00:42:10</p>
      </Chip>
      <Chip speed={0.8} className="right-[5%] top-[26%] w-64 lg:right-[8%]">
        <p className="flex items-center gap-1.5 text-[11px] text-accent">
          <ShieldCheck className="size-3.5" /> Regla del día
        </p>
        <p className="mt-1.5 text-[13px] leading-snug">Si pierdo dos operaciones seguidas, cierro la plataforma.</p>
      </Chip>
      <Chip speed={1.9} className="bottom-[14%] left-[12%] w-60">
        <p className="mb-2 text-[11px] text-muted">Checklist pre-sesión</p>
        {["Calendario económico", "Niveles marcados", "Riesgo definido"].map((t, i) => (
          <p key={t} className="flex items-center gap-2 py-0.5 text-[12px]">
            <span className={`grid size-4 place-items-center rounded ${i < 2 ? "bg-accent text-black" : "border border-white/20"}`}>{i < 2 && <Check className="size-3" strokeWidth={3} />}</span>
            {t}
          </p>
        ))}
      </Chip>
      <Chip speed={1.1} className="right-[10%] bottom-[16%] w-52">
        <p className="flex items-center gap-1.5 text-[11px] text-orange">
          <BellRing className="size-3.5" /> 14:25 · Nueva York
        </p>
        <p className="mt-1 text-[12px] text-muted">Revisa tu plan antes de la apertura</p>
      </Chip>

      <div className="hero-copy relative mx-auto max-w-4xl px-5 text-center">
        <p className="hero-fade mx-auto mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-muted backdrop-blur">
          <span className="size-1.5 rounded-full bg-accent pulse-dot shadow-[0_0_8px_rgb(var(--accent))]" />
          Centro de control personal para traders
        </p>
        <h1 className="font-display text-[clamp(2.6rem,7.5vw,6rem)] leading-[0.98] font-semibold tracking-[-0.035em]">
          <span className="hero-line block overflow-hidden pb-[0.08em]">
            <span className="block">Tu disciplina,</span>
          </span>
          <span className="hero-line block overflow-hidden pb-[0.08em]">
            <span className="block bg-gradient-to-r from-accent via-accent to-accent-2 bg-clip-text text-transparent">en un solo panel.</span>
          </span>
        </h1>
        <p className="hero-fade mx-auto mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">
          Sesiones, reglas, tareas, notas y rutinas organizadas en un espacio sereno. Sin señales. Sin ruido. Sólo tu proceso.
        </p>
        <div className="hero-fade mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/app"
            className="group inline-flex h-12 items-center gap-2 rounded-2xl bg-accent px-6 text-[15px] font-semibold text-black shadow-[0_0_0_1px_rgb(var(--accent)/0.6),0_12px_40px_-8px_rgb(var(--accent)/0.7)] transition hover:brightness-110"
          >
            Empezar gratis <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
          <a href="#producto" className="glass inline-flex h-12 items-center !rounded-2xl px-6 text-[15px] font-medium text-fg/90 hover:text-fg">
            Ver el producto
          </a>
        </div>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-bg" aria-hidden />
    </section>
  );
}
