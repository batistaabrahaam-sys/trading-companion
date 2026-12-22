"use client";

import { useEffect, useRef, useState } from "react";
import { createCarScene, type CarScene } from "@/lib/car/scene";
import { CAR_NAME } from "@/lib/car/look";
import type { CarSettings } from "@/types/domain";
import { cn } from "@/lib/utils";

const calm = () => document.documentElement.dataset.reduceMotion === "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The 3D car. It draws only while it is on screen and `paused` is false. */
export default function CarViewer({ car, paused = false, className }: { car: CarSettings; paused?: boolean; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<CarScene | null>(null);
  const latest = useRef({ car, paused });
  const visible = useRef(true);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    latest.current = { car, paused };
    scene.current?.setLook(car);
    scene.current?.setSpin(car.spin && !calm());
    scene.current?.setActive(!paused && visible.current && !document.hidden);
  }, [car, paused]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let gone = false;
    let started = false;
    // a canvas whose WebGL context was released cannot be used again, so each mount makes its own
    const canvas = document.createElement("canvas");
    canvas.className = "absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing";
    canvas.setAttribute("aria-hidden", "true");
    el.append(canvas);

    const sync = () => scene.current?.setActive(!latest.current.paused && visible.current && !document.hidden);
    const start = () => {
      started = true;
      createCarScene(canvas, latest.current.car, { spin: latest.current.car.spin && !calm(), lowPower: document.documentElement.dataset.perf === "performance" })
        .then((s) => {
          if (gone) return s.dispose();
          scene.current = s;
          s.setLook(latest.current.car);
          sync();
          setState("ready");
        })
        .catch(() => !gone && setState("failed"));
    };
    const io = new IntersectionObserver(([e]) => {
      visible.current = e.isIntersecting;
      if (e.isIntersecting && !started) start();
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
    <div ref={host} role="img" aria-label={`${CAR_NAME} en 3D. Arrastra para girarlo.`} data-testid="car-viewer" data-state={state} className={cn("relative overflow-hidden select-none", className)}>
      {state === "loading" && <p className="absolute inset-0 grid animate-pulse place-items-center text-xs text-muted">Cargando el auto…</p>}
      {state === "failed" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/models/gt3-rs.webp" alt="" className="absolute inset-0 m-auto max-h-[80%] w-[88%] object-contain" />
      )}
    </div>
  );
}
