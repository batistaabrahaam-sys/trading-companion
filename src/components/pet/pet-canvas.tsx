"use client";

import { useEffect, useRef, useState } from "react";
import { createPetScene, type PetLook, type PetScene } from "@/lib/pet/scene";
import { cn } from "@/lib/utils";

const isCalm = () => document.documentElement.dataset.reduceMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The 3D penguin. Draws only while it is on screen. `fed` changes when it eats, and it reacts. */
export default function PetCanvas({ look, fed = 0, label, className }: { look: PetLook; fed?: number; label: string; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<PetScene | null>(null);
  const latest = useRef(look);
  const meal = useRef(fed);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const { mood, level, orange } = look;

  useEffect(() => {
    latest.current = { mood, level, orange };
    scene.current?.setLook(latest.current);
  }, [mood, level, orange]);

  useEffect(() => {
    if (fed > meal.current) scene.current?.cheer();
    meal.current = fed;
  }, [fed]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let gone = false;
    let started = false;
    let visible = true;
    // a canvas whose WebGL context was released cannot be used again, so each mount makes its own
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full cursor-pointer touch-pan-y";
    canvas.setAttribute("aria-hidden", "true");
    el.append(canvas);
    const sync = () => scene.current?.setActive(visible && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !started) {
        started = true;
        createPetScene(canvas, latest.current, { calm: isCalm(), lowPower: document.documentElement.dataset.perf === "performance" })
          .then((s) => {
            if (gone) return s.dispose();
            scene.current = s;
            s.setLook(latest.current);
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
    <div ref={host} role="img" aria-label={label} data-testid="pet" data-state={state} data-mood={mood} data-level={level} className={cn("relative overflow-hidden select-none", className)}>
      {state === "loading" && <p className="absolute inset-0 grid animate-pulse place-items-center text-xs text-muted">Despertando…</p>}
      {state === "failed" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/models/pet/photo.webp" alt="" className="absolute inset-0 m-auto h-[88%] object-contain" />
      )}
    </div>
  );
}
