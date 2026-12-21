"use client";

/*
  Static SVG on purpose. Animated arcs (and before that a drop-shadow filter) inside glass cards
  (backdrop-filter) made iOS Safari leave a dark square behind the rings until the page was zoomed.
  No JS animation, no CSS filter, no transform, nothing drawn outside the SVG box.
*/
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
  const r = (size - glow) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.min(1, Math.max(0, value));
  const half = size / 2;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={half} cy={half} r={r} fill="none" style={{ stroke: "rgb(var(--line) / 0.07)" }} strokeWidth={stroke} />
        {v > 0 && (
          <g transform={`rotate(-90 ${half} ${half})`} fill="none" stroke={color} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)}>
            {/* soft glow as a wide, faint stroke (no CSS filter) */}
            <circle cx={half} cy={half} r={r} strokeWidth={glow} strokeOpacity={0.22} />
            <circle cx={half} cy={half} r={r} strokeWidth={stroke} />
          </g>
        )}
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}
