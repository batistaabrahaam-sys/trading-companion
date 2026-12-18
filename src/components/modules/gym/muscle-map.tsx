"use client";

import { cn } from "@/lib/utils";
import type { MuscleStat } from "@/lib/gym/progress";
import type { MuscleGroup } from "@/types/domain";

/**
 * Interactive front/back body map. Each region is a muscle group colored by the
 * sets done in the last 14 days (one hue, darker = less).
 */
type Shape = { g: MuscleGroup | null; d?: string; e?: [number, number, number, number]; r?: [number, number, number, number, number] };

const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${120 - Number(x)} ${y}`);

const SILHOUETTE: Shape[] = [
  { g: null, e: [60, 22, 13, 15] },
  { g: null, r: [54, 35, 12, 9, 3] },
  { g: null, e: [27, 104, 6, 15] },
  { g: null, e: [93, 104, 6, 15] },
  { g: null, e: [25, 126, 5, 6] },
  { g: null, e: [95, 126, 5, 6] },
  { g: null, d: "M46 120 L74 120 L78 134 L42 134 Z" },
  { g: null, e: [51, 193, 6, 5] },
  { g: null, e: [69, 193, 6, 5] },
  { g: null, e: [50, 244, 7, 5] },
  { g: null, e: [70, 244, 7, 5] },
];

const pecL = "M60 46 L42 48 Q35 60 42 73 L60 75 Z";
const obl = "M42 75 L48 77 L48 118 L44 113 Q40 95 42 75 Z";
const quadL = "M42 134 L59 134 L57 189 L45 189 Q39 160 42 134 Z";
const latL = "M44 56 L58 64 L58 100 L47 93 Q40 75 44 56 Z";
const hamL = "M42 146 L59 146 L57 189 L45 189 Q40 168 42 146 Z";

const FRONT: Shape[] = [
  ...SILHOUETTE,
  { g: "shoulders", e: [35, 53, 10, 9] },
  { g: "shoulders", e: [85, 53, 10, 9] },
  { g: "chest", d: pecL },
  { g: "chest", d: mirror(pecL) },
  { g: "biceps", e: [31, 76, 7, 14] },
  { g: "biceps", e: [89, 76, 7, 14] },
  { g: "abs", r: [49, 77, 22, 43, 6] },
  { g: "abs", d: obl },
  { g: "abs", d: mirror(obl) },
  { g: "legs", d: quadL },
  { g: "legs", d: mirror(quadL) },
  { g: "legs", e: [50, 217, 7, 21] },
  { g: "legs", e: [70, 217, 7, 21] },
];

const BACK: Shape[] = [
  ...SILHOUETTE,
  { g: "back", d: "M60 38 L43 50 L60 63 L77 50 Z" },
  { g: "back", d: latL },
  { g: "back", d: mirror(latL) },
  { g: "back", r: [50, 99, 20, 20, 5] },
  { g: "shoulders", e: [35, 53, 10, 9] },
  { g: "shoulders", e: [85, 53, 10, 9] },
  { g: "triceps", e: [31, 76, 7, 14] },
  { g: "triceps", e: [89, 76, 7, 14] },
  { g: "legs", e: [51, 134, 10, 11] },
  { g: "legs", e: [69, 134, 10, 11] },
  { g: "legs", d: hamL },
  { g: "legs", d: mirror(hamL) },
  { g: "legs", e: [50, 217, 7, 21] },
  { g: "legs", e: [70, 217, 7, 21] },
];

function Figure({ shapes, title, stats, max, selected, onSelect, compact }: { shapes: Shape[]; title: string; stats: Map<MuscleGroup, MuscleStat>; max: number; selected: MuscleGroup | null; onSelect?: (g: MuscleGroup) => void; compact?: boolean }) {
  const groups = [...new Set(shapes.map((s) => s.g).filter((g): g is MuscleGroup => !!g))];
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 120 252" className={cn(compact ? "h-40" : "h-64 sm:h-72")} aria-label={`Vista ${title.toLowerCase()}`} role="group">
        {shapes
          .filter((s) => !s.g)
          .map((s, i) => (
            <Part key={`n${i}`} s={s} fill="rgb(255 255 255 / 0.06)" stroke="rgb(255 255 255 / 0.08)" />
          ))}
        {groups.map((g) => {
          const st = stats.get(g)!;
          const t = max > 0 ? st.setsRecent / max : 0;
          const fill = st.setsRecent > 0 ? `rgb(var(--emerald) / ${(0.28 + 0.67 * t).toFixed(2)})` : "rgb(255 255 255 / 0.09)";
          const sel = selected === g;
          const label = `${st.label}: ${st.setsRecent} series en los últimos 14 días`;
          return (
            <g
              key={g}
              role={onSelect ? "button" : undefined}
              tabIndex={onSelect ? 0 : undefined}
              aria-label={label}
              aria-pressed={onSelect ? sel : undefined}
              onClick={() => onSelect?.(g)}
              onKeyDown={(e) => {
                if (onSelect && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onSelect(g);
                }
              }}
              className={cn(onSelect && "cursor-pointer outline-none [&:focus-visible>*]:stroke-white")}
            >
              <title>{label}</title>
              {shapes
                .filter((s) => s.g === g)
                .map((s, i) => (
                  <Part key={i} s={s} fill={fill} stroke={sel ? "rgb(255 255 255 / 0.95)" : "rgb(255 255 255 / 0.14)"} strokeWidth={sel ? 1.6 : 0.8} />
                ))}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">{title}</figcaption>
    </figure>
  );
}

function Part({ s, fill, stroke, strokeWidth = 0.8 }: { s: Shape; fill: string; stroke: string; strokeWidth?: number }) {
  const common = { fill, stroke, strokeWidth, style: { transition: "fill .3s" } };
  if (s.e) return <ellipse cx={s.e[0]} cy={s.e[1]} rx={s.e[2]} ry={s.e[3]} {...common} />;
  if (s.r) return <rect x={s.r[0]} y={s.r[1]} width={s.r[2]} height={s.r[3]} rx={s.r[4]} {...common} />;
  return <path d={s.d} {...common} />;
}

export function MuscleMap({ muscles, selected, onSelect, compact }: { muscles: MuscleStat[]; selected?: MuscleGroup | null; onSelect?: (g: MuscleGroup) => void; compact?: boolean }) {
  const stats = new Map(muscles.map((m) => [m.id, m]));
  const max = Math.max(0, ...muscles.map((m) => m.setsRecent));
  return (
    <div>
      <div className="flex justify-center gap-4 sm:gap-8">
        <Figure shapes={FRONT} title="Frontal" stats={stats} max={max} selected={selected ?? null} onSelect={onSelect} compact={compact} />
        <Figure shapes={BACK} title="Posterior" stats={stats} max={max} selected={selected ?? null} onSelect={onSelect} compact={compact} />
      </div>
      <div className="mt-2 flex items-center justify-center gap-2 text-[10px] text-muted" aria-hidden>
        <span>Menos</span>
        <span className="h-1.5 w-24 rounded-full bg-gradient-to-r from-[rgb(var(--emerald)/0.28)] to-[rgb(var(--emerald)/0.95)]" />
        <span>Más series (14 días)</span>
      </div>
    </div>
  );
}
