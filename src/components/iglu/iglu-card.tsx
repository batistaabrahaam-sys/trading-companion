"use client";

import { useEffect, useRef, useState } from "react";
import type { CardFace, CardScene } from "@/lib/iglu/card-scene";
import type { CardStyle } from "@/lib/iglu/membership";
import { readFonts } from "@/lib/share/card";
import { cn } from "@/lib/utils";

/** The Iglu Member card. Drag it to turn it. Without WebGL it is a picture. */
export function IgluCard({ style, name, since, className }: { style: CardStyle; name: string; since: string; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<CardScene | null>(null);
  const latest = useRef({ style, name, since });
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const before = latest.current;
    latest.current = { style, name, since };
    if (before.style !== style || before.name !== name || before.since !== since) scene.current?.set(style, { name, since, fonts: readFonts() });
  }, [style, name, since]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let gone = false;
    let started = false;
    let visible = false;
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing";
    canvas.setAttribute("aria-hidden", "true");
    el.append(canvas);
    const sync = () => scene.current?.setActive(visible && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !started) {
        started = true;
        const calm = document.documentElement.dataset.reduceMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const first = latest.current;
        const face = (v: typeof first): CardFace => ({ name: v.name, since: v.since, fonts: readFonts() });
        import("@/lib/iglu/card-scene")
          .then((m) => m.createCardScene(canvas, first.style, face(first), calm))
          .then((s) => {
            if (gone) return s.dispose();
            scene.current = s;
            if (latest.current !== first) s.set(latest.current.style, face(latest.current));
            sync();
            setState("ready");
          })
          .catch(() => !gone && setState("failed"));
      }
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      gone = true;
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      scene.current?.dispose();
      scene.current = null;
      canvas.remove();
    };
  }, []);

  return (
    <div ref={host} role="img" aria-label={`Tarjeta Iglu Member ${style === "black" ? "negra" : "plata"} de ${name}`} data-testid="iglu-card" data-state={state} data-style={style} className={cn("relative aspect-[1.6] w-full select-none", className)}>
      {state !== "ready" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/iglu/${style}.webp`} alt="" draggable={false} className="pointer-events-none absolute inset-0 size-full object-contain" />
      )}
    </div>
  );
}
