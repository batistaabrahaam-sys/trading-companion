"use client";

import { useRef } from "react";
import { gsap, useGSAP } from "@/lib/motion/gsap";

const TEXT = "No es un journal de operaciones. No te da señales. Es el lugar donde tu proceso se vuelve visible: lo que planeas, lo que cumples y lo que aprendes, día tras día.";

/** Scroll-scrubbed word reveal; reader controls the pace. */
export function Principles() {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.fromTo(".pr-word", { opacity: 0.12 }, { opacity: 1, stagger: 0.05, ease: "none", scrollTrigger: { trigger: ".pr-text", start: "top 80%", end: "bottom 45%", scrub: true } });
      });
    },
    { scope: root },
  );
  return (
    <section id="principios" ref={root} className="relative mx-auto max-w-5xl px-5 py-28 sm:py-40">
      <div className="hairline mb-16" />
      <p className="pr-text font-display text-[clamp(1.7rem,4.2vw,3.4rem)] leading-[1.15] font-medium tracking-tight">
        {TEXT.split(" ").map((w, i) => (
          <span key={i} className={`pr-word ${/señales|proceso|visible/.test(w) ? "text-accent" : ""}`}>
            {w}{" "}
          </span>
        ))}
      </p>
      <div className="mt-16 grid gap-4 sm:grid-cols-3">
        {[
          ["Local-first", "Funciona sin conexión. Tus datos primero en tu dispositivo."],
          ["Sincronizado", "Con tu cuenta, el mismo panel en PC y móvil en tiempo real."],
          ["Privado", "Las claves de IA viven en el servidor; nada sensible en el navegador."],
        ].map(([t, d]) => (
          <div key={t} className="glass p-5">
            <p className="font-display font-semibold">{t}</p>
            <p className="mt-1 text-sm text-muted">{d}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
