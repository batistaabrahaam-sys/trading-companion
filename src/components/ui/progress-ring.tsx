"use client";

import { motion } from "framer-motion";

export function ProgressRing({
  value,
  size = 120,
  stroke = 8,
  children,
  color = "rgb(var(--accent))",
}: {
  value: number; // 0..1
  size?: number;
  stroke?: number;
  children?: React.ReactNode;
  color?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "rgb(var(--line) / 0.07)" }} strokeWidth={stroke} />
        {/* Glow drawn as a wide, faint stroke: a CSS filter (drop-shadow) here made
            Android Chrome paint an opaque square behind the ring inside glass cards. */}
        {[
          { width: stroke + 6, opacity: 0.22 },
          { width: stroke, opacity: 1 },
        ].map((layer, i) => (
          <motion.circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeOpacity={layer.opacity}
            strokeWidth={layer.width}
            strokeLinecap="round"
            strokeDasharray={c}
            initial={{ strokeDashoffset: c }}
            animate={{ strokeDashoffset: c * (1 - v) }}
            transition={{ duration: 1.1, ease: [0.2, 0.8, 0.2, 1] }}
          />
        ))}
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}
