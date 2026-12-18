"use client";

import Link from "next/link";
import { useRef } from "react";
import { ArrowRight } from "lucide-react";
import { gsap, useGSAP } from "@/lib/motion/gsap";
import { Logo } from "@/components/brand";

export function FinalCta() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(".cta-card", { scale: 0.86, opacity: 0.4, borderRadius: 64 }, { scale: 1, opacity: 1, borderRadius: 32, ease: "none", scrollTrigger: { trigger: ".cta-card", start: "top 95%", end: "center 60%", scrub: 0.6 } });
      });
    },
    { scope: root },
  );
  return (
    <section ref={root} className="px-5 pb-10">
      <div className="cta-card glass relative mx-auto max-w-5xl overflow-hidden !rounded-[32px] px-6 py-16 text-center sm:py-24">
        <div className="pointer-events-none absolute -bottom-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-accent/25 blur-[120px]" aria-hidden />
        <h2 className="relative font-display text-3xl font-semibold tracking-tight text-balance sm:text-5xl">Empieza tu próxima sesión con un plan.</h2>
        <p className="relative mx-auto mt-4 max-w-md text-muted">Sin tarjeta. Instálala en tu móvil o escritorio como app.</p>
        <Link
          href="/app"
          className="group relative mt-8 inline-flex h-12 items-center gap-2 rounded-2xl bg-accent px-7 text-[15px] font-semibold text-black shadow-[0_12px_40px_-8px_rgb(var(--accent)/0.8)] hover:brightness-110"
        >
          Abrir Penguin Companion <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </div>
      <footer className="mx-auto mt-14 flex max-w-5xl flex-col items-center justify-between gap-4 border-t border-white/5 pt-8 text-xs text-muted sm:flex-row">
        <Logo />
        <p>Herramienta de organización personal. No constituye asesoramiento financiero.</p>
      </footer>
    </section>
  );
}
