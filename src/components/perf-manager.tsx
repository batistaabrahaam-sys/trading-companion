"use client";

import { useEffect } from "react";

type NavigatorHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
};

/**
 * PerformanceManager: keeps the Liquid Glass effects cheap.
 * - marks low-end devices (data-lowend) so the Equilibrado profile lowers blur;
 * - pauses CSS animations while the tab is hidden (data-hidden);
 * - cursor reflections on glass cards: one passive pointer listener, throttled to one
 *   frame, only on precise pointers and only while the option is on. No permanent loop.
 */
export function PerformanceManager() {
  useEffect(() => {
    const d = document.documentElement;
    const n = navigator as NavigatorHints;
    const lowEnd =
      (n.hardwareConcurrency > 0 && n.hardwareConcurrency <= 2) ||
      (n.deviceMemory ?? 8) <= 2 ||
      !!n.connection?.saveData;
    d.dataset.lowend = String(lowEnd);

    const onVisibility = () => {
      d.dataset.hidden = String(document.hidden);
    };
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);

    const fine = window.matchMedia("(pointer: fine)");
    let lit: HTMLElement | null = null;
    let frame = 0;
    let last: PointerEvent | null = null;
    const clear = () => {
      if (lit) lit.removeAttribute("data-lit");
      lit = null;
    };
    const paint = () => {
      frame = 0;
      const e = last;
      if (!e) return;
      const ds = d.dataset;
      if (
        !fine.matches ||
        ds.cursor !== "true" ||
        ds.perf === "performance" ||
        ds.reduceMotion === "true" ||
        ds.card === "solid"
      )
        return clear();
      const el = (
        e.target instanceof Element ? e.target.closest(".glass") : null
      ) as HTMLElement | null;
      if (el !== lit) clear();
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
      el.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
      if (!lit) el.setAttribute("data-lit", "");
      lit = el;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      last = e;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => clear();
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
      clear();
    };
  }, []);
  return null;
}
