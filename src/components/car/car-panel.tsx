"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { EyeOff, Palette, RotateCcw } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { CALIPERS, CAR_CREDIT, CAR_NAME, DEFAULT_CAR, PAINTS, WHEELS } from "@/lib/car/look";
import type { CarSettings } from "@/types/domain";
import { cn } from "@/lib/utils";

// ssr: false keeps three.js out of the server bundle
const CarViewer = dynamic(() => import("./car-viewer"), { ssr: false });

/** Home card with the user's car, and the dialog to customize it. */
export function CarPanel({ editing }: { editing: boolean }) {
  const car = useAppStore((s) => s.settings.car);
  const setSettings = useAppStore((s) => s.setSettings);
  const [open, setOpen] = useState(false);
  const set = (patch: Partial<CarSettings>) => setSettings({ car: { ...car, ...patch } });

  return (
    <section className="glass ios-flat relative h-full min-h-56 overflow-hidden xl:min-h-52" aria-label={`Mi ${CAR_NAME}`}>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-b from-transparent to-black/30 light:to-slate-900/10" />
      <div aria-hidden className="pointer-events-none absolute inset-x-[4%] bottom-[4%] h-[44%] bg-[radial-gradient(closest-side,rgb(var(--accent)/0.3),rgb(var(--accent)/0.1)_60%,transparent)]" />
      <CarViewer car={car} paused={open} className="!absolute inset-0" />
      <header className="pointer-events-none relative flex items-center justify-between gap-2 p-5">
        <h2 className="font-display text-[15px] font-semibold">{CAR_NAME}</h2>
        {editing ? (
          <button type="button" onClick={() => set({ visible: false })} className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-bg-2/60 px-2.5 py-1 text-[11px] text-muted hover:text-fg">
            <EyeOff className="size-3" /> Ocultar
          </button>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-bg-2/60 px-2.5 py-1 text-[11px] text-muted hover:border-accent/40 hover:text-fg">
            <Palette className="size-3" /> Personalizar
          </button>
        )}
      </header>

      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <DialogContent title={`Personaliza tu ${CAR_NAME}`} description="Arrastra el auto para girarlo. Los cambios se guardan solos." className="max-w-2xl">
            <CarViewer car={car} className="!sticky -top-4 z-10 -mx-5 -mt-4 mb-4 h-52 border-b border-white/6 bg-bg-2 bg-[radial-gradient(closest-side,rgb(var(--accent)/0.22),transparent)] sm:h-72" />
            <div className="space-y-5">
              <Swatches label="Carrocería" value={car.paint} options={PAINTS} onChange={(paint) => set({ paint })} />
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted">Acabado</p>
                <Segmented<CarSettings["finish"]>
                  size="sm"
                  value={car.finish}
                  onChange={(finish) => set({ finish })}
                  options={[
                    { value: "gloss", label: "Brillante" },
                    { value: "metallic", label: "Metalizado" },
                    { value: "matte", label: "Mate" },
                  ]}
                />
              </div>
              <Swatches label="Rines" value={car.wheels} options={WHEELS} onChange={(wheels) => set({ wheels })} />
              <Swatches label="Pinzas de freno" value={car.calipers} options={CALIPERS} onChange={(calipers) => set({ calipers })} />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-3 text-sm">
                  <Switch checked={car.spin} onCheckedChange={(spin) => set({ spin })} aria-label="Dar vueltas solo" /> Dar vueltas solo
                </label>
                <Button size="sm" variant="ghost" onClick={() => setSettings({ car: { ...DEFAULT_CAR } })}>
                  <RotateCcw /> Original
                </Button>
              </div>
              <CarCredit />
            </div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}

export function CarCredit() {
  return (
    <p className="text-[11px] text-muted">
      <a href={CAR_CREDIT.source} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
        {CAR_CREDIT.text}
      </a>{" "}
      (
      <a href={CAR_CREDIT.license} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-fg">
        CC BY 4.0
      </a>
      ).
    </p>
  );
}

function Swatches({ label, value, options, onChange }: { label: string; value: string; options: { label: string; hex: string }[]; onChange: (hex: string) => void }) {
  const current = options.find((o) => o.hex === value);
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted">
        {label} · <span className="text-fg">{current?.label ?? "Personalizado"}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.hex}
            type="button"
            role="radio"
            aria-checked={o.hex === value}
            aria-label={o.label}
            title={o.label}
            onClick={() => onChange(o.hex)}
            className={cn("size-9 rounded-full border-2 transition-transform hover:scale-105", o.hex === value ? "border-accent ring-2 ring-accent/40" : "border-white/20")}
            style={{ background: o.hex }}
          />
        ))}
        <label className={cn("flex h-9 items-center gap-2 rounded-full border pr-3 pl-1.5 text-xs", current ? "border-white/10 text-muted" : "border-accent text-fg")}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label={`${label}: otro color`} />
          Otro
        </label>
      </div>
    </div>
  );
}
