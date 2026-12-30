"use client";

import { memo, useMemo } from "react";
import type { StationBoard } from "@/types/domain";
import { boundsOf, decodePts, pathOf } from "@/lib/station/model";
import { ShapeSvg } from "./board-item";

/** A small drawing of what a board has. Enough to recognise it; long boards are drawn only in part. */
export const BoardThumb = memo(function BoardThumb({ board, className }: { board: Pick<StationBoard, "items" | "background">; className?: string }) {
  const { items, background } = board;
  const drawn = useMemo(() => items.slice(-160), [items]);
  const b = useMemo(() => boundsOf(drawn), [drawn]);
  if (!b) return <div className={className} style={{ background: background.color }} />;
  const pad = Math.max(b.w, b.h, 200) * 0.06;
  return (
    <svg viewBox={`${b.x - pad} ${b.y - pad} ${Math.max(200, b.w) + pad * 2} ${Math.max(140, b.h) + pad * 2}`} className={className} style={{ background: background.color }} aria-hidden>
      {drawn.map((i) => {
        const at = `translate(${i.x} ${i.y})`;
        switch (i.t) {
          case "note":
          case "text": {
            const rows = Math.min(7, Math.ceil(i.text.length / Math.max(6, i.w / (i.size * 0.55))));
            const pad = i.t === "note" ? 18 : 2;
            return (
              <g key={i.id} transform={at}>
                {i.t === "note" && <rect width={i.w} height={i.h} rx={6} fill={i.paper} />}
                {Array.from({ length: rows }, (_, r) => (
                  <rect key={r} x={pad} y={pad + r * i.size * 1.3 + i.size * 0.3} width={(i.w - pad * 2) * (r === rows - 1 ? 0.6 : 0.96)} height={i.size * 0.55} rx={i.size * 0.2} fill={i.color} opacity={i.t === "note" ? 0.4 : 0.75} />
                ))}
              </g>
            );
          }
          case "pen":
            return <path key={i.id} transform={`${at} scale(${i.w / i.ow} ${i.h / i.oh})`} d={pathOf(decodePts(i.d))} fill="none" stroke={i.color} strokeWidth={i.width} strokeLinecap="round" opacity={i.hl ? 0.42 : 1} />;
          case "shape":
            return (
              <g key={i.id} transform={at}>
                <ShapeSvg i={i} />
              </g>
            );
          case "mark":
            return <circle key={i.id} transform={at} cx={i.w / 2} cy={i.h / 2} r={i.w / 2} fill={i.color} />;
          case "image":
            return (
              <g key={i.id} transform={at}>
                <rect width={i.w} height={i.h} rx={8} fill="#8fa3bf" />
                <path d={`M0 ${i.h * 0.9}L${i.w * 0.35} ${i.h * 0.45}L${i.w * 0.6} ${i.h * 0.75}L${i.w * 0.75} ${i.h * 0.6}L${i.w} ${i.h * 0.9}V${i.h}H0Z`} fill="#fff" opacity={0.5} />
              </g>
            );
          case "video":
            return (
              <g key={i.id} transform={at}>
                <rect width={i.w} height={i.h} rx={8} fill="#0f1219" />
                <path d={`M${i.w * 0.42} ${i.h * 0.36}L${i.w * 0.62} ${i.h * 0.5}L${i.w * 0.42} ${i.h * 0.64}Z`} fill="#fff" />
              </g>
            );
          case "link":
            return (
              <g key={i.id} transform={at}>
                <rect width={i.w} height={i.h} rx={14} fill="#fff" stroke="#0002" />
                <rect x={12} y={18} width={46} height={46} rx={10} fill="#111827" />
                <rect x={72} y={24} width={i.w * 0.5} height={12} rx={5} fill="#334155" />
              </g>
            );
        }
      })}
    </svg>
  );
});
