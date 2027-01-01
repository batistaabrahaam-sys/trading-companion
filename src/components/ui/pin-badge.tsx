"use client";

import { useId } from "react";
import { Award, Lock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { PIN_META, type PinTier } from "@/lib/progress/pins";

/**
 * Enamel pin. Each tier has its own outline so a collection reads at a glance:
 * Bronce circle, Plata cog, Oro shield, Platino hexagon, Diamante gem, Élite star.
 */
const star = (points: number, outer: number, inner: number, rot = -90) =>
  Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = ((rot + (i * 180) / points) * Math.PI) / 180;
    return `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");

const SHAPE: Record<PinTier, { el: "circle" | "polygon" | "path"; v: string }> = {
  bronze: { el: "circle", v: "45" },
  silver: { el: "polygon", v: star(14, 47, 42) },
  gold: { el: "path", v: "M50 4 L89 17 V47 C89 72 71 88 50 97 C29 88 11 72 11 47 V17 Z" },
  platinum: { el: "polygon", v: "50,3 91,26.5 91,73.5 50,97 9,73.5 9,26.5" },
  diamond: { el: "polygon", v: "27,8 73,8 96,36 50,96 4,36" },
  elite: { el: "polygon", v: star(8, 48, 37, -90) },
};

function Shape({ tier, ...rest }: { tier: PinTier } & React.SVGProps<SVGElement>) {
  const s = SHAPE[tier];
  if (s.el === "circle") return <circle cx="50" cy="50" r={s.v} {...(rest as React.SVGProps<SVGCircleElement>)} />;
  if (s.el === "path") return <path d={s.v} {...(rest as React.SVGProps<SVGPathElement>)} />;
  return <polygon points={s.v} {...(rest as React.SVGProps<SVGPolygonElement>)} />;
}

export function PinBadge({
  tier,
  size = 56,
  locked,
  icon: Icon = Award,
  className,
  label,
}: {
  tier: PinTier;
  size?: number;
  locked?: boolean;
  icon?: LucideIcon;
  className?: string;
  label?: string;
}) {
  const meta = PIN_META[tier];
  const id = `${useId().replace(/:/g, "")}-${tier}-${locked ? "l" : "u"}`;
  const c = meta.color;
  const center = tier === "diamond" ? 42 : tier === "gold" ? 47 : 50;
  const Glyph = locked ? Lock : Icon;
  return (
    <div
      className={cn("relative grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `Pin ${meta.name}${locked ? " (bloqueado)" : ""}`}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full overflow-visible" aria-hidden style={{ filter: locked ? undefined : `drop-shadow(0 6px 14px rgb(${c} / 0.45))` }}>
        <defs>
          <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: locked ? "rgb(var(--line) / 0.16)" : `rgb(${c})` }} />
            <stop offset="0.5" style={{ stopColor: locked ? "rgb(var(--line) / 0.07)" : `rgb(${c} / 0.55)` }} />
            <stop offset="1" style={{ stopColor: locked ? "rgb(var(--line) / 0.12)" : `rgb(${c} / 0.9)` }} />
          </linearGradient>
          <radialGradient id={`${id}-enamel`} cx="0.35" cy="0.3" r="0.9">
            <stop offset="0" stopColor={locked ? "rgb(40 44 56)" : `rgb(${c} / 0.55)`} />
            <stop offset="1" stopColor="rgb(8 10 18)" />
          </radialGradient>
          <clipPath id={`${id}-clip`}>
            <Shape tier={tier} />
          </clipPath>
        </defs>
        {/* metal rim */}
        <Shape tier={tier} fill={`url(#${id}-rim)`} style={{ stroke: locked ? "rgb(var(--line) / 0.14)" : "rgb(255 255 255 / 0.6)" }} strokeWidth="1.5" strokeLinejoin="round" />
        {/* enamel face */}
        <g transform={`translate(50 ${center}) scale(0.76) translate(-50 -${center})`}>
          <Shape tier={tier} fill={`url(#${id}-enamel)`} stroke={locked ? "none" : `rgb(${c} / 0.9)`} strokeWidth="2" strokeLinejoin="round" />
        </g>
        {/* gloss */}
        {!locked && (
          <g clipPath={`url(#${id}-clip)`}>
            <ellipse cx="30" cy="16" rx="52" ry="26" fill="rgb(255 255 255 / 0.16)" />
          </g>
        )}
      </svg>
      <Glyph
        className={cn("relative", locked ? "text-[rgb(176_184_200)]" : "text-snow drop-shadow-[0_1px_2px_rgb(0_0_0/0.6)]")}
        style={{ width: size * 0.34, height: size * 0.34, marginTop: tier === "diamond" ? -size * 0.12 : tier === "gold" ? -size * 0.04 : 0 }}
        aria-hidden
      />
    </div>
  );
}
