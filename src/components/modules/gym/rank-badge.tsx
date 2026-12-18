"use client";

import { Crown, Flame, Gem, Lock, Medal, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RankId } from "@/lib/gym/progress";

const ICON = { bronze: Shield, silver: Medal, gold: Crown, diamond: Gem, elite: Flame } as const;

/** Rank insignia: a faceted hexagon in the rank's own color. */
export function RankBadge({ id, color, size = 56, locked, className, label }: { id: RankId; color: string; size?: number; locked?: boolean; className?: string; label?: string }) {
  const Icon = locked ? Lock : ICON[id];
  const gid = `rb-${id}-${locked ? "l" : "u"}`;
  return (
    <div className={cn("relative grid shrink-0 place-items-center", className)} style={{ width: size, height: size }} role="img" aria-label={label ?? `Insignia ${id}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden style={{ filter: locked ? undefined : `drop-shadow(0 6px 18px rgb(${color} / 0.45))` }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={locked ? "rgb(255 255 255 / 0.10)" : `rgb(${color})`} />
            <stop offset="1" stopColor={locked ? "rgb(255 255 255 / 0.03)" : `rgb(${color} / 0.45)`} />
          </linearGradient>
        </defs>
        <polygon points="50,4 91,27 91,73 50,96 9,73 9,27" fill={`url(#${gid})`} stroke={locked ? "rgb(255 255 255 / 0.12)" : "rgb(255 255 255 / 0.55)"} strokeWidth="2.5" />
        <polygon points="50,16 80,33 80,67 50,84 20,67 20,33" fill="rgb(0 0 0 / 0.28)" stroke={locked ? "none" : "rgb(255 255 255 / 0.25)"} strokeWidth="1.5" />
        {!locked && <polygon points="50,4 91,27 50,50 9,27" fill="rgb(255 255 255 / 0.14)" />}
      </svg>
      <Icon className={cn("relative", locked ? "text-muted" : "text-white")} style={{ width: size * 0.36, height: size * 0.36 }} />
    </div>
  );
}
