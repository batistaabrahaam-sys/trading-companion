"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Native range input with the Liquid Glass track (keyboard + screen-reader friendly). */
export function Slider({
  value,
  max,
  min = 0,
  step = 1,
  onChange,
  onCommit,
  label,
  valueText,
  className,
  color = "var(--accent)",
}: {
  value: number;
  max: number;
  min?: number;
  step?: number;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  label: string;
  valueText?: string;
  className?: string;
  /** RGB triplet expression, e.g. "var(--emerald)" */
  color?: string;
}) {
  const pct = max > min ? ((Math.min(max, Math.max(min, value)) - min) / (max - min)) * 100 : 0;
  return (
    <input
      type="range"
      min={min}
      max={max || 1}
      step={step}
      value={Math.min(max || 1, value)}
      aria-label={label}
      aria-valuetext={valueText}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
      onKeyUp={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
      className={cn("tc-range", className)}
      style={{ "--pct": `${pct}%`, "--range": color } as React.CSSProperties}
    />
  );
}
