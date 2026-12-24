"use client";

import dynamic from "next/dynamic";
import type { PetLook } from "@/lib/pet/scene";
import { cn } from "@/lib/utils";

// ssr: false keeps three.js out of the server bundle
const Canvas = dynamic(() => import("./pet-canvas"), { ssr: false });

/** The penguin on its stage. */
export function PetStage({ className, ...props }: { look: PetLook; fed?: number; label: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <div aria-hidden className="pointer-events-none absolute inset-x-[8%] bottom-0 h-[46%] bg-[radial-gradient(closest-side,rgb(var(--accent)/0.3),rgb(var(--accent)/0.08)_62%,transparent)]" />
      <Canvas {...props} className="!absolute inset-0" />
    </div>
  );
}

export function PetBar({ label, value, tone = "bg-accent" }: { label: string; value: number; tone?: string }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="text-muted">{label}</span>
        <span className="font-medium tabular-nums">{value}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn("h-full rounded-full transition-[width] duration-700", tone)} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
