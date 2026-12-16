"use client";

import Image from "next/image";
import { useRef } from "react";
import { Check } from "lucide-react";
import { gsap, useGSAP, MQ } from "@/lib/motion/gsap";
import { cn } from "@/lib/utils";

export function FeatureSplit({
  id,
  eyebrow,
  title,
  text,
  bullets,
  image,
  alt,
  reverse,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  text: string;
  bullets: string[];
  image: string;
  alt: string;
  reverse?: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // frame expands from an inset card to its full rounded box
        gsap.fromTo(
          ".fs-frame",
          { clipPath: "inset(14% 12% 14% 12% round 36px)" },
          { clipPath: "inset(0% 0% 0% 0% round 28px)", ease: "none", scrollTrigger: { trigger: ".fs-frame", start: "top 90%", end: "center 55%", scrub: 0.6 } },
        );
        // image drifts inside the frame (independent parallax layer)
        gsap.fromTo(".fs-img", { yPercent: -8, scale: 1.18 }, { yPercent: 8, scale: 1.08, ease: "none", scrollTrigger: { trigger: ".fs-frame", start: "top bottom", end: "bottom top", scrub: true } });
        gsap.from(".fs-text > *", { y: 32, opacity: 0, stagger: 0.08, duration: 1, ease: "expo.out", scrollTrigger: { trigger: ".fs-text", start: "top 80%" } });
      });
      mm.add(MQ.desktop, () => {
        gsap.fromTo(".fs-deco", { y: 120 }, { y: -120, ease: "none", scrollTrigger: { trigger: root.current, start: "top bottom", end: "bottom top", scrub: true } });
      });
    },
    { scope: root },
  );
  return (
    <section id={id} ref={root} className="relative mx-auto grid max-w-6xl items-center gap-10 px-5 py-20 md:grid-cols-[1.25fr_1fr] md:gap-16 md:py-28">
      <div className={cn("relative", reverse && "md:order-2")}>
        <div className="fs-deco pointer-events-none absolute -top-10 -left-10 size-56 rounded-full bg-accent/25 blur-[90px]" aria-hidden />
        <div className="fs-frame glass relative aspect-[4/3] overflow-hidden !rounded-[28px] !p-0">
          <Image src={image} alt={alt} fill sizes="(min-width: 768px) 55vw, 92vw" className="fs-img object-cover object-top will-change-transform" />
          <div className="pointer-events-none absolute inset-0 rounded-[28px] ring-1 ring-white/10 ring-inset" />
        </div>
      </div>
      <div className="fs-text">
        <p className="text-[11px] font-semibold tracking-[0.2em] text-accent uppercase">{eyebrow}</p>
        <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{title}</h2>
        <p className="mt-4 leading-relaxed text-muted">{text}</p>
        <ul className="mt-6 space-y-2.5">
          {bullets.map((b) => (
            <li key={b} className="flex items-start gap-3 text-sm">
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                <Check className="size-3" strokeWidth={3} />
              </span>
              {b}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
