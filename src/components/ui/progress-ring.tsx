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
  const glow = stroke + 6;
  // keep every stroke inside the SVG box (no overflow-visible): Safari mis-sized its repaint
  // area and left a dark square behind the rings inside glass (backdrop-filter) cards
  const r = (size - glow) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  return (
    <div className="relative isolate grid place-items-center" style={{ width: size, height: size, transform: "translateZ(0)" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "rgb(var(--line) / 0.07)" }} strokeWidth={stroke} />
        {/* Glow drawn as a wide, faint stroke: a CSS filter (drop-shadow) here made
            Android Chrome paint an opaque square behind the ring inside glass cards. */}
        {[
          { width: glow, opacity: 0.22 },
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
        </g>
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}
