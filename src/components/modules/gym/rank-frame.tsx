import type { CSSProperties, ReactNode } from "react";
import { GYM_RANKS } from "@/lib/gym/ranks";
import { cn } from "@/lib/utils";

const at = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [100 + r * Math.cos(a), 100 + r * Math.sin(a)] as const;
};
const ring = (n: number, from = 0) => Array.from({ length: n }, (_, i) => from + (i * 360) / n);
const p = ([x, y]: readonly [number, number]) => `${x.toFixed(1)},${y.toFixed(1)}`;
/** A spike that comes out of the ring. */
const spike = (deg: number, half: number, r0: number, r1: number) => `${p(at(deg - half, r0))} ${p(at(deg, r1))} ${p(at(deg + half, r0))}`;

/** Lights that go around, by rank. */
const SPARKS = [0, 0, 1, 2, 3, 5];

/**
 * The frame around the pin of the month. Each rank adds light and movement: Aprendiz is a still ring, Boss has a crown,
 * rays, and sparks going around. The styles are in globals.css (.rank-frame).
 */
export function RankFrame({ rank, size, still, children, className }: { rank: number; size: number; still?: boolean; children: ReactNode; className?: string }) {
  const { color, name, id } = GYM_RANKS[rank];
  const gem = (deg: number, r: number, s: number) => {
    const [x, y] = at(deg, r);
    return (
      <g key={deg} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${deg})`}>
        <path d={`M0 ${-s} L${s * 0.72} 0 L0 ${s} L${-s * 0.72} 0 Z`} fill={`rgb(${color})`} stroke="rgb(255 255 255 / 0.85)" strokeWidth="1" />
        <path d={`M0 ${-s} L${s * 0.72} 0 L0 0 Z`} fill="rgb(255 255 255 / 0.55)" />
      </g>
    );
  };
  return (
    <div className={cn("rank-frame", still && "is-still", className)} data-rank={rank} style={{ width: size, height: size, "--r": color } as CSSProperties} role="group" aria-label={`Marco de rango ${name}`}>
      {rank >= 1 && <span aria-hidden className="rank-halo" />}
      {rank >= 4 && <span aria-hidden className="rank-rays" />}
      <svg viewBox="0 0 200 200" aria-hidden className="absolute inset-0 size-full overflow-visible">
        <defs>
          <linearGradient id={`rf-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="white" stopOpacity="0.95" />
            <stop offset="0.22" stopColor={`rgb(${color})`} />
            <stop offset="0.5" stopColor={`rgb(${color})`} stopOpacity="0.45" />
            <stop offset="0.74" stopColor={`rgb(${color})`} />
            <stop offset="1" stopColor="white" stopOpacity="0.75" />
          </linearGradient>
        </defs>
        {rank >= 4 && ring(rank === 5 ? 16 : 12, 15).map((d) => <polygon key={d} points={spike(d, 5, 82, 92)} fill={`url(#rf-${id})`} opacity="0.9" />)}
        <circle cx="100" cy="100" r="80" fill="none" stroke="rgb(6 9 16 / 0.55)" strokeWidth={rank ? 9 : 5} />
        <circle cx="100" cy="100" r="80" fill="none" stroke={`url(#rf-${id})`} strokeWidth={[2.5, 4, 5, 5.5, 6, 7][rank]} />
        {rank >= 2 && <circle cx="100" cy="100" r="71" fill="none" stroke={`rgb(${color} / 0.75)`} strokeWidth="1.5" strokeDasharray="1.5 6.5" strokeLinecap="round" />}
        {rank === 2 && ring(4).map((d) => gem(d, 80, 6))}
        {rank === 3 && ring(6).map((d) => gem(d, 80, d % 180 === 0 ? 10 : 7))}
        {rank === 4 && ring(4).map((d) => gem(d, 81, d ? 10 : 13))}
        {rank === 5 && ring(6, 0).filter(Boolean).map((d) => gem(d, 81, 9))}
      </svg>
      {rank >= 3 && <span aria-hidden className="rank-arc" />}
      {rank >= 1 && <span aria-hidden className="rank-sweep" />}
      {ring(SPARKS[rank]).map((d, i) => (
        <span key={d} aria-hidden className="rank-orbit" style={{ "--a": `${d}deg`, animationDuration: `${[0, 0, 7, 6, 5.5, 5][rank]}s`, animationDelay: `${-i * 0.35}s` } as CSSProperties}>
          <i />
        </span>
      ))}
      <div className="relative z-10">{children}</div>
      {rank === 5 && (
        <svg viewBox="0 0 64 40" aria-hidden className="rank-crown">
          <defs>
            <linearGradient id="rf-crown" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff6cf" />
              <stop offset="0.45" stopColor="#ffc53d" />
              <stop offset="1" stopColor="#b06a08" />
            </linearGradient>
          </defs>
          <path d="M8 34 L3 9 L19 20 L32 2 L45 20 L61 9 L56 34 Q32 40 8 34 Z" fill="url(#rf-crown)" stroke="#7a4300" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M9 29 Q32 35 55 29" fill="none" stroke="#7a4300" strokeOpacity="0.55" strokeWidth="1.4" />
          {[
            [3, 9, 2.8],
            [32, 3, 3.4],
            [61, 9, 2.8],
          ].map(([x, y, r]) => (
            <circle key={x} cx={x} cy={y} r={r} fill="#fff3c4" stroke="#b06a08" strokeWidth="0.8" />
          ))}
          <path d="M32 17 L36 23 L32 29 L28 23 Z" fill="#ff4a3d" stroke="#fff" strokeOpacity="0.8" strokeWidth="0.8" />
        </svg>
      )}
    </div>
  );
}
