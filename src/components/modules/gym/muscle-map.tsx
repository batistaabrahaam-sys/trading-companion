"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import type { MuscleStat } from "@/lib/gym/progress";
import type { MuscleGroup } from "@/types/domain";

/**
 * Interactive front/back anatomical mannequin. Each muscle is drawn as its own
 * shape and colored by the sets done in the last 14 days (one hue, brighter =
 * more). Shapes are drawn for the left half and mirrored, so both sides match.
 */
type BodyGroup = Exclude<MuscleGroup, "cardio">;
type Shape = { g: BodyGroup; d: string };

const W = 200;
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${W - Number(x)} ${y}`);
const both = (g: BodyGroup, d: string): Shape[] => [
  { g, d },
  { g, d: mirror(d) },
];

/* ------------------------------- silhouette ------------------------------- */
const TORSO = "M100 62 L88 62 C80 66 72 68 64 72 C58 76 56 86 57 98 C58 114 60 128 63 146 C64 160 60 174 56 190 L100 194 Z";
const UPPER_ARM = "M62 76 C48 79 40 90 38 106 C36 120 36 132 37 144 L48 144 C49 132 51 120 55 107 Z";
const FOREARM = "M37 144 C33 158 31 172 31 188 L40 188 C42 172 45 158 48 144 Z";
const LEG =
  "M56 188 C51 212 51 240 54 266 C56 280 57 290 57 300 C55 320 55 345 57 372 L70 372 C72 345 74 322 75 300 C76 290 78 278 81 266 C86 240 93 214 98 198 L100 192 Z";
const SILHOUETTE = [TORSO, UPPER_ARM, FOREARM, LEG].flatMap((d) => [d, mirror(d)]);

/* ---------------------------------- front ---------------------------------- */
const FRONT: Shape[] = [
  ...both("shoulders", "M64 72 C55 73 47 80 45 92 C44 99 46 104 49 107 C52 96 57 86 67 80 Z"),
  ...both("chest", "M98 76 C90 72 77 72 68 78 C61 84 58 94 59 104 C67 112 83 113 98 108 Z"),
  ...both("biceps", "M50 108 C44 112 41 120 41 129 C41 135 42 140 45 143 C48 134 51 122 54 111 Z"),
  ...both("abs", "M87 114 Q98 112 98 114 L98 127 Q92 129 87 128 Z"),
  ...both("abs", "M87 131 Q93 130 98 130 L98 144 Q92 145 87 144 Z"),
  ...both("abs", "M87 147 Q93 147 98 147 L98 161 Q92 162 87 161 Z"),
  ...both("abs", "M87 164 Q93 164 98 164 L98 186 Q90 182 87 172 Z"),
  ...both("abs", "M60 112 C66 116 76 118 84 118 L84 170 C76 168 69 162 66 154 C66 138 64 124 60 112 Z"),
  ...both("legs", "M56 204 C52 222 52 244 56 262 C60 270 64 272 66 268 C64 246 64 224 69 204 Z"),
  ...both("legs", "M71 200 C67 222 67 246 70 266 C74 271 78 270 80 264 C82 244 84 222 85 202 Z"),
  ...both("legs", "M86 236 C83 248 81 262 83 270 C87 272 91 268 91 260 C91 252 89 243 86 236 Z"),
  ...both("legs", "M59 300 C57 318 58 336 61 354 L66 354 C66 336 66 318 65 300 Z"),
  ...both("legs", "M68 300 C71 316 73 332 71 350 L68 354 C67 336 67 318 68 300 Z"),
];

/* ---------------------------------- back ----------------------------------- */
const BACK: Shape[] = [
  ...both("back", "M100 50 L92 54 C87 63 77 69 65 74 C77 80 88 92 94 112 L100 120 Z"),
  ...both("shoulders", "M64 72 C55 73 47 80 45 92 C44 99 46 104 49 107 C52 96 57 86 67 80 Z"),
  ...both("back", "M60 96 C57 108 59 122 64 136 C70 148 79 157 90 162 L95 148 C90 132 85 116 79 103 C74 98 67 95 60 96 Z"),
  ...both("back", "M93 152 L99 152 L99 188 L90 188 C89 176 90 163 93 152 Z"),
  ...both("triceps", "M51 106 C44 110 40 120 40 130 C40 137 42 141 45 143 C48 134 52 122 55 110 Z"),
  ...both("legs", "M100 192 C88 188 70 190 61 198 C55 208 57 221 65 227 C77 233 90 231 100 225 Z"),
  ...both("legs", "M58 236 C55 250 56 263 60 274 L72 274 C72 258 73 245 75 236 C70 232 62 232 58 236 Z"),
  ...both("legs", "M77 236 C79 248 81 262 81 274 L92 272 C92 258 92 244 90 234 C86 232 80 232 77 236 Z"),
  ...both("legs", "M57 290 C51 304 53 322 60 336 C65 328 67 312 66 296 Z"),
  ...both("legs", "M69 294 C69 310 71 326 76 337 C81 324 81 306 76 292 Z"),
];

function Figure({
  shapes,
  title,
  stats,
  max,
  selected,
  onSelect,
  compact,
}: {
  shapes: Shape[];
  title: string;
  stats: Map<MuscleGroup, MuscleStat>;
  max: number;
  selected: MuscleGroup | null;
  onSelect?: (g: MuscleGroup) => void;
  compact?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const groups = [...new Set(shapes.map((s) => s.g))];
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 200 392" className={cn(compact ? "h-44" : "h-72 sm:h-80")} aria-label={`Vista ${title.toLowerCase()}`} role="group">
        <defs>
          <linearGradient id={`${uid}-skin`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: "rgb(var(--line) / 0.10)" }} />
            <stop offset="1" style={{ stopColor: "rgb(var(--line) / 0.04)" }} />
          </linearGradient>
          <radialGradient id={`${uid}-floor`}>
            <stop offset="0" stopColor="rgb(var(--emerald) / 0.35)" />
            <stop offset="1" stopColor="rgb(var(--emerald) / 0)" />
          </radialGradient>
          <filter id={`${uid}-glow`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* floor glow */}
        <ellipse cx="100" cy="382" rx="52" ry="8" fill={`url(#${uid}-floor)`} />
        <ellipse cx="100" cy="382" rx="40" ry="5" fill="none" stroke="rgb(var(--emerald) / 0.25)" strokeWidth="0.8" />
        {/* body */}
        <g fill={`url(#${uid}-skin)`}>
          <ellipse cx="100" cy="30" rx="15" ry="19" />
          <path d="M93 46 L107 46 L110 66 L90 66 Z" />
          {SILHOUETTE.map((d, i) => (
            <path key={i} d={d} />
          ))}
          <ellipse cx="35" cy="197" rx="5" ry="9" />
          <ellipse cx="165" cy="197" rx="5" ry="9" />
          <ellipse cx="63" cy="378" rx="9" ry="5" />
          <ellipse cx="137" cy="378" rx="9" ry="5" />
        </g>
        {groups.map((g) => {
          const st = stats.get(g)!;
          const t = max > 0 ? st.setsRecent / max : 0;
          const active = st.setsRecent > 0;
          const fill = active ? `rgb(var(--emerald) / ${(0.3 + 0.65 * t).toFixed(2)})` : "rgb(var(--line) / 0.13)";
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
              filter={sel || t > 0.66 ? `url(#${uid}-glow)` : undefined}
              className={cn(onSelect && "cursor-pointer outline-none [&:focus-visible>path]:stroke-white [&:hover>path]:stroke-white/60")}
            >
              <title>{label}</title>
              {shapes
                .filter((s) => s.g === g)
                .map((s, i) => (
                  <path
                    key={i}
                    d={s.d}
                    fill={fill}
                    stroke={sel ? "rgb(var(--line) / 0.95)" : active ? "rgb(var(--emerald) / 0.6)" : "rgb(var(--line) / 0.24)"}
                    strokeWidth={sel ? 1.4 : 0.7}
                    strokeLinejoin="round"
                    style={{ transition: "fill .3s, stroke .3s" }}
                  />
                ))}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-[10px] font-semibold tracking-[0.14em] text-muted uppercase">{title}</figcaption>
    </figure>
  );
}

export function MuscleMap({
  muscles,
  selected,
  onSelect,
  compact,
}: {
  muscles: MuscleStat[];
  selected?: MuscleGroup | null;
  onSelect?: (g: MuscleGroup) => void;
  compact?: boolean;
}) {
  const stats = new Map(muscles.map((m) => [m.id, m]));
  const max = Math.max(0, ...muscles.map((m) => m.setsRecent));
  return (
    <div>
      <div className="flex justify-center gap-2 sm:gap-6">
        <Figure shapes={FRONT} title="Frontal" stats={stats} max={max} selected={selected ?? null} onSelect={onSelect} compact={compact} />
        <Figure shapes={BACK} title="Posterior" stats={stats} max={max} selected={selected ?? null} onSelect={onSelect} compact={compact} />
      </div>
      <div className="mt-2 flex items-center justify-center gap-2 text-[10px] text-muted" aria-hidden>
        <span>Menos</span>
        <span className="h-1.5 w-24 rounded-full bg-gradient-to-r from-[rgb(var(--emerald)/0.3)] to-[rgb(var(--emerald)/0.95)]" />
        <span>Más series (14 días)</span>
      </div>
    </div>
  );
}
