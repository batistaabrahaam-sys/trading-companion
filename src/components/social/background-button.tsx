"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Contrast, Image as ImageIcon, Pipette } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const COLORS = [
  { hex: "#000000", label: "Negro" },
  { hex: "#16181d", label: "Grafito" },
  { hex: "#0f1b33", label: "Azul noche" },
  { hex: "#ffffff", label: "Blanco" },
  { hex: "#f6efe0", label: "Crema" },
];

/** Chooses a plain background for Social Hub, so the posts read better than over the wallpaper. */
export function BackgroundButton() {
  const bg = useAppStore((s) => s.settings.socialBg);
  const setSettings = useAppStore((s) => s.setSettings);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const own = !!bg && !COLORS.some((c) => c.hex === bg);
  const swatch = "relative grid size-9 place-items-center rounded-full border border-white/20 transition hover:scale-105 focus-visible:ring-2 focus-visible:ring-accent";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Fondo de lectura"
        title="Fondo de lectura"
        aria-expanded={open}
        data-testid="social-bg"
        onClick={() => setOpen((v) => !v)}
        className={cn("grid size-9 place-items-center rounded-xl transition hover:bg-white/[0.06] hover:text-fg", bg ? "text-accent" : "text-muted")}
      >
        <Contrast className="size-[18px]" />
      </button>
      {open && (
        <div role="group" aria-label="Fondo de lectura" className="glass glass-floating absolute top-11 -right-24 z-50 w-64 !rounded-2xl p-4 sm:right-0">
          <p className="text-[13px] font-semibold">Fondo de lectura</p>
          <p className="mt-0.5 text-xs text-muted">Solo cambia en Social Hub.</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button type="button" aria-label="El fondo de la app" title="El fondo de la app" aria-pressed={!bg} onClick={() => setSettings({ socialBg: null })} className={cn(swatch, "text-muted", !bg && "ring-2 ring-accent")}>
              <ImageIcon className="size-4" />
            </button>
            {COLORS.map((c) => (
              <button key={c.hex} type="button" aria-label={c.label} title={c.label} aria-pressed={bg === c.hex} onClick={() => setSettings({ socialBg: c.hex })} className={cn(swatch, bg === c.hex && "ring-2 ring-accent")} style={{ background: c.hex }}>
                {bg === c.hex && <Check className="size-4 text-accent" />}
              </button>
            ))}
            <label title="Otro color" className={cn(swatch, "cursor-pointer text-muted", own && "ring-2 ring-accent")} style={own ? { background: bg } : undefined}>
              <Pipette className={cn("size-4", own && "text-accent")} />
              <input type="color" aria-label="Otro color" value={bg ?? "#000000"} onChange={(e) => setSettings({ socialBg: e.target.value })} className="absolute inset-0 size-full cursor-pointer opacity-0" />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
