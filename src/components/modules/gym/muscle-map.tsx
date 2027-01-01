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
/* Slim, realistic proportions: about 8 heads tall, shoulders two heads wide,
   narrow waist, long legs. Left half only; the right half is mirrored. */
const TORSO =
  "M100 58 L93 58 C90 63 80 65 68 67 C61 69 58 76 60 86 C62 96 64 104 65 112 C67 126 72 138 76 148 C74 160 70 170 69 182 L72 196 L100 200 Z";
const UPPER_ARM = "M60 70 C54 76 52 90 52 108 C52 124 53 138 55 150 L64 150 C64 136 64 120 64 104 C64 92 64 80 66 72 Z";
const FOREARM = "M55 150 C53 166 54 188 58 206 L65 206 C65 188 65 168 64 150 Z";
const LEG =
  "M69 182 C66 205 66 235 71 262 C73 272 73 280 72 290 C69 305 69 330 75 362 L84 364 C86 335 88 308 87 290 C87 280 89 270 92 255 C95 238 97 218 99 200 Z";
const NECK = "M93 42 C94 50 94 56 92 60 L108 60 C106 56 106 50 107 42 Z";
const SILHOUETTE = [TORSO, UPPER_ARM, FOREARM, LEG].flatMap((d) => [d, mirror(d)]);

/* ---------------------------------- front ---------------------------------- */
const DELTOID = "M70 67 C62 67 56 72 54 80 C53 89 54 97 56 104 C59 100 62 92 64 84 C66 78 69 73 72 70 Z";
const FRONT: Shape[] = [
  ...both("shoulders", DELTOID),
  ...both("chest", "M98 72 C90 70 80 71 72 74 C67 78 65 86 66 96 C72 104 85 108 98 104 Z"),
  ...both("biceps", "M56 106 C53 114 53 126 54 138 C56 144 58 147 60 147 C62 138 63 124 63 108 C61 104 58 104 56 106 Z"),
  ...both("abs", "M90 110 Q95 109 99 109 L99 123 Q94 124 90 123 Z"),
  ...both("abs", "M90 126 Q95 126 99 126 L99 140 Q94 141 90 140 Z"),
  ...both("abs", "M90 143 Q95 143 99 143 L99 157 Q94 158 90 157 Z"),
  ...both("abs", "M90 160 L99 160 L99 182 Q93 178 90 168 Z"),
  ...both("abs", "M68 110 C74 113 81 115 87 115 L87 172 C82 168 78 162 77 154 C75 140 71 124 68 110 Z"),
  ...both("legs", "M69 196 C67 215 67 238 71 260 C74 266 77 266 79 262 C78 240 78 218 80 198 Z"),
  ...both("legs", "M81 198 C80 220 80 244 82 264 C85 268 88 266 89 260 C91 240 93 220 95 204 Z"),
  ...both("legs", "M89 240 C86 248 85 260 87 268 C90 271 93 266 93 258 C93 250 91 244 89 240 Z"),
  ...both("legs", "M73 294 C71 312 72 332 76 352 L80 352 C79 332 79 312 79 294 Z"),
  ...both("legs", "M84 296 C87 312 87 330 84 350 L81 350 C81 330 81 312 84 296 Z"),
];

/* ---------------------------------- back ----------------------------------- */
const BACK: Shape[] = [
  ...both("back", "M100 46 L94 50 C91 58 84 63 70 67 C80 72 90 84 95 104 L100 112 Z"),
  ...both("shoulders", DELTOID),
  ...both("back", "M65 100 C64 112 66 126 71 138 C76 146 83 152 91 156 L95 140 C91 126 86 114 80 104 C75 100 70 99 65 100 Z"),
  ...both("back", "M93 148 L99 148 L99 178 L90 178 C90 168 91 158 93 148 Z"),
  ...both("triceps", "M55 106 C52 116 52 128 53 140 C55 145 57 148 59 148 C61 138 62 124 62 108 C60 104 57 104 55 106 Z"),
  ...both("legs", "M100 184 C90 180 78 181 72 188 C67 198 69 212 76 218 C85 223 94 221 100 216 Z"),
  ...both("legs", "M70 226 C68 242 69 256 72 270 L82 270 C82 256 82 242 84 228 C79 224 74 224 70 226 Z"),
  ...both("legs", "M86 228 C88 242 89 256 89 268 L93 262 C94 250 96 238 97 226 C94 224 89 225 86 228 Z"),
  ...both("legs", "M71 294 C67 308 68 324 73 338 C77 330 79 314 78 298 Z"),
  ...both("legs", "M81 296 C81 312 82 326 86 338 C89 326 89 308 86 294 Z"),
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
        <ellipse cx="100" cy="378" rx="46" ry="7" fill={`url(#${uid}-floor)`} />
        <ellipse cx="100" cy="378" rx="34" ry="4.5" fill="none" stroke="rgb(var(--emerald) / 0.25)" strokeWidth="0.8" />
        {/* body */}
        <g fill={`url(#${uid}-skin)`}>
          <ellipse cx="100" cy="26" rx="13.5" ry="18" />
          <path d={NECK} />
          {SILHOUETTE.map((d, i) => (
            <path key={i} d={d} />
          ))}
          {/* hands and feet */}
          <ellipse cx="61" cy="217" rx="4.5" ry="11" />
          <ellipse cx="139" cy="217" rx="4.5" ry="11" />
          <ellipse cx="80" cy="370" rx="7" ry="5" />
          <ellipse cx="120" cy="370" rx="7" ry="5" />
        </g>
        {groups.map((g) => {
          const st = stats.get(g)!;
          const t = max > 0 ? st.setsRecent / max : 0;
          const active = st.setsRecent > 0;
          const fill = active ? `rgb(var(--emerald) / ${(0.3 + 0.65 * t).toFixed(2)})` : "rgb(var(--line) / 0.13)";
          const sel = selected === g;
          const label = `${st.label}: ${st.setsRecent} series`;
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
  period = "14 días",
}: {
  muscles: MuscleStat[];
  selected?: MuscleGroup | null;
  onSelect?: (g: MuscleGroup) => void;
  compact?: boolean;
  period?: string;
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
        <span>Más series ({period})</span>
      </div>
    </div>
  );
}
