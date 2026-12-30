"use client";

import { useCallback, useMemo, useRef, useState } from "react";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Camera {
  x: number;
  y: number;
  k: number;
}

/**
 * Pan and zoom of a surface. It moves one layer with a CSS transform, without rendering React, so it stays
 * smooth with a lot of content. `onMove` lets the surface follow (background pattern, limits).
 */
export function useCamera(opts: { min: number; max: number; clamp?: (c: Camera, view: { w: number; h: number }) => Camera; onMove?: (c: Camera) => void }) {
  const view = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const cam = useRef<Camera>({ x: 0, y: 0, k: 1 });
  const [zoom, setZoom] = useState(100);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { min, max, clamp, onMove } = opts;

  const set = useCallback(
    (next: Camera) => {
      const v = view.current;
      const l = layer.current;
      if (!v || !l) return;
      let c = { ...next, k: Math.min(max, Math.max(min, next.k)) };
      if (clamp) c = clamp(c, { w: v.clientWidth, h: v.clientHeight });
      cam.current = c;
      l.style.transform = `translate(${c.x}px, ${c.y}px) scale(${c.k})`;
      l.style.setProperty("--k", String(c.k));
      onMove?.(c);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setZoom(Math.round(c.k * 100)), 80);
    },
    [min, max, clamp, onMove],
  );
  /** Zooms keeping the point (px, py) of the screen in place. */
  const zoomAt = useCallback(
    (px: number, py: number, k: number) => {
      const r = view.current?.getBoundingClientRect();
      if (!r) return;
      const c = cam.current;
      const nk = Math.min(max, Math.max(min, k));
      const x = px - r.left;
      const y = py - r.top;
      set({ k: nk, x: x - ((x - c.x) / c.k) * nk, y: y - ((y - c.y) / c.k) * nk });
    },
    [min, max, set],
  );
  const zoomBy = useCallback(
    (f: number) => {
      const r = view.current?.getBoundingClientRect();
      if (r) zoomAt(r.left + r.width / 2, r.top + r.height / 2, cam.current.k * f);
    },
    [zoomAt],
  );
  const toWorld = useCallback((px: number, py: number) => {
    const r = view.current!.getBoundingClientRect();
    const c = cam.current;
    return { x: (px - r.left - c.x) / c.k, y: (py - r.top - c.y) / c.k };
  }, []);
  /** Shows the whole box, never larger than `maxK`. */
  const fit = useCallback(
    (b: Box | null, pad: { x: number; top: number; bottom: number }, maxK = 1) => {
      const v = view.current;
      if (!v) return;
      const w = v.clientWidth - pad.x * 2;
      const h = v.clientHeight - pad.top - pad.bottom;
      if (!b) return set({ k: maxK, x: v.clientWidth / 2, y: pad.top + h / 2 });
      const k = Math.min(max, Math.max(min, Math.min(maxK, w / Math.max(1, b.w), h / Math.max(1, b.h))));
      set({ k, x: pad.x + w / 2 - (b.x + b.w / 2) * k, y: pad.top + h / 2 - (b.y + b.h / 2) * k });
    },
    [min, max, set],
  );
  const get = useCallback(() => cam.current, []);
  const center = useCallback(() => {
    const r = view.current!.getBoundingClientRect();
    return toWorld(r.left + r.width / 2, r.top + r.height / 2);
  }, [toWorld]);

  return useMemo(() => ({ view, layer, get, zoom, set, zoomAt, zoomBy, toWorld, fit, center }), [zoom, get, set, zoomAt, zoomBy, toWorld, fit, center]);
}
