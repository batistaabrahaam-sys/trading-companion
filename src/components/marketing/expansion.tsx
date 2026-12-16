"use client";

import Image from "next/image";
import { useRef } from "react";
import { gsap, useGSAP, MQ } from "@/lib/motion/gsap";

const CAPTIONS = [
  { k: "01", t: "Próxima sesión", d: "Cuenta regresiva y checklist antes de cada apertura." },
  { k: "02", t: "Regla del día", d: "Tus reglas favoritas rotan para no olvidarlas." },
  { k: "03", t: "Widgets a tu medida", d: "Reordena y oculta lo que no uses." },
];

/**
 * Image expansion: a framed product shot grows into a full-bleed viewport
 * while the user scrolls (clip-path + counter-scale, no layout thrash).
 */
export function Expansion() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MQ.desktop, () => {
        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: { trigger: root.current, start: "top top", end: "+=180%", pin: ".exp-pin", scrub: 0.8, anticipatePin: 1 },
        });
        tl.fromTo(".exp-frame", { clipPath: "inset(16% 18% 16% 18% round 40px)" }, { clipPath: "inset(0% 0% 0% 0% round 0px)", duration: 1 })
          .fromTo(".exp-img", { scale: 1.18, yPercent: 4 }, { scale: 1, yPercent: 0, duration: 1 }, 0)
          .to(".exp-title", { opacity: 0, y: -60, duration: 0.45 }, 0)
          .fromTo(".exp-shade", { opacity: 0 }, { opacity: 1, duration: 0.4 }, 0.6)
          .fromTo(".exp-cap", { opacity: 0, y: 40 }, { opacity: 1, y: 0, stagger: 0.12, duration: 0.3 }, 0.75)
          .to({}, { duration: 0.35 }); // hold at full-bleed
      });
      mm.add(MQ.mobile, () => {
        gsap.fromTo(
          ".exp-frame",
          { clipPath: "inset(6% 6% 6% 6% round 28px)" },
          { clipPath: "inset(0% 0% 0% 0% round 20px)", ease: "none", scrollTrigger: { trigger: ".exp-frame", start: "top 85%", end: "center 45%", scrub: true } },
        );
        gsap.fromTo(".exp-img", { scale: 1.15 }, { scale: 1, ease: "none", scrollTrigger: { trigger: ".exp-frame", start: "top bottom", end: "bottom top", scrub: true } });
        gsap.from(".exp-cap", { opacity: 0, y: 24, stagger: 0.1, scrollTrigger: { trigger: ".exp-caps", start: "top 85%" } });
      });
    },
    { scope: root },
  );

  return (
    <section id="producto" ref={root} className="relative">
      <div className="exp-pin relative flex min-h-[100svh] flex-col items-center justify-center overflow-hidden py-16 md:h-[100svh] md:py-0">
        <div className="exp-title relative z-10 mb-8 px-5 text-center md:absolute md:top-[6%] md:mb-0">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-accent uppercase">El producto</p>
          <h2 className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-5xl">Todo tu día, de un vistazo.</h2>
        </div>
        <div className="exp-frame relative aspect-[16/10] w-[92vw] overflow-hidden rounded-[20px] md:absolute md:inset-0 md:aspect-auto md:w-full md:rounded-none">
          <Image
            src="/shots/dashboard.jpg"
            alt="Vista del dashboard de Trading Companion con próxima sesión, prioridades y regla del día"
            fill
            sizes="100vw"
            priority={false}
            className="exp-img object-cover object-top will-change-transform"
          />
          <div className="exp-shade absolute inset-0 bg-[linear-gradient(to_bottom,rgb(var(--bg)/0.9),transparent_16%,transparent_45%,rgb(var(--bg)/0.6)_70%,rgb(var(--bg))_100%)] opacity-0" />
          <div className="exp-caps absolute inset-x-0 bottom-0 hidden gap-4 p-10 md:grid md:grid-cols-3 lg:px-16 lg:pb-14">
            {CAPTIONS.map((c) => (
              <div key={c.k} className="exp-cap glass glass-strong !rounded-2xl p-5">
                <p className="font-mono text-xs text-accent">{c.k}</p>
                <p className="mt-1 font-display text-lg font-semibold">{c.t}</p>
                <p className="mt-1 text-sm text-muted">{c.d}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="exp-caps mt-6 grid w-[92vw] gap-3 md:hidden">
          {CAPTIONS.map((c) => (
            <div key={c.k} className="exp-cap glass !rounded-2xl p-4">
              <p className="font-mono text-xs text-accent">{c.k}</p>
              <p className="mt-0.5 font-display font-semibold">{c.t}</p>
              <p className="mt-0.5 text-sm text-muted">{c.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
