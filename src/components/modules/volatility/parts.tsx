"use client";

import { Activity, AlertTriangle, CheckCircle2, Clock, Feather, KeyRound, Zap } from "lucide-react";
import type { SourceInfo, VolLevel } from "@/lib/volatility/types";
import { cn } from "@/lib/utils";

export const LEVEL_META: Record<VolLevel, { label: string; short: string; text: string; bg: string; ring: string; icon: React.ReactNode }> = {
  low: { label: "Volatilidad baja", short: "Baja", text: "text-emerald", bg: "bg-emerald/12", ring: "border-emerald/30", icon: <Feather /> },
  medium: { label: "Volatilidad media", short: "Media", text: "text-orange", bg: "bg-orange/12", ring: "border-orange/30", icon: <Activity /> },
  high: { label: "Volatilidad alta", short: "Alta", text: "text-danger", bg: "bg-danger/12", ring: "border-danger/30", icon: <Zap /> },
};

export const fmtNum = (n: number | null | undefined, d = 2) =>
  n == null || !Number.isFinite(n) ? "—" : n.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtSigned = (n: number | null | undefined, d = 2, unit = "") => (n == null || !Number.isFinite(n) ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmtNum(Math.abs(n), d)}${unit}`);
export const fmtDay = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`)) : "—";
export const fmtClock = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(iso)) : "—";
export const ordinal = (p: number | null | undefined) => (p == null || !Number.isFinite(p) ? "—" : `P${Math.round(p)}`);

export function LevelBadge({ level, className, size = "md" }: { level: VolLevel; className?: string; size?: "sm" | "md" }) {
  const m = LEVEL_META[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-semibold",
        m.text,
        m.bg,
        m.ring,
        size === "sm" ? "h-6 px-2 text-[11px] [&_svg]:size-3" : "h-8 px-3 text-xs [&_svg]:size-3.5",
        className,
      )}
    >
      {m.icon}
      {m.label}
    </span>
  );
}

/** 0–100 percentile track with the tercile boundaries marked. */
export function PercentileMeter({ value, label }: { value: number | null | undefined; label: string }) {
  const v = value == null || !Number.isFinite(value) ? null : Math.max(0, Math.min(100, value));
  return (
    <div className="space-y-1" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v ?? undefined} aria-valuetext={v == null ? "sin datos" : `percentil ${Math.round(v)}`}>
      <div className="relative h-2 overflow-hidden rounded-full bg-white/[0.06]">
        <div className="absolute inset-y-0 left-0 w-1/3 bg-emerald/20" />
        <div className="absolute inset-y-0 left-1/3 w-1/3 bg-orange/20" />
        <div className="absolute inset-y-0 left-2/3 w-1/3 bg-danger/20" />
        <span className="absolute inset-y-0 left-1/3 w-0.5 bg-bg" />
        <span className="absolute inset-y-0 left-2/3 w-0.5 bg-bg" />
        {v != null && (
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg bg-fg shadow-[0_0_10px_rgb(255_255_255/0.5)] transition-[left] duration-700"
            style={{ left: `${v}%` }}
          />
        )}
      </div>
      <div className="flex justify-between text-[10px] text-muted tabular-nums">
        <span>Baja</span>
        <span>Media</span>
        <span>Alta</span>
      </div>
    </div>
  );
}

const STATUS: Record<SourceInfo["status"], { label: string; cls: string; icon: React.ReactNode }> = {
  ok: { label: "Al día", cls: "text-emerald", icon: <CheckCircle2 /> },
  stale: { label: "Retrasado", cls: "text-orange", icon: <Clock /> },
  unavailable: { label: "No disponible", cls: "text-danger", icon: <AlertTriangle /> },
  "not-configured": { label: "Sin configurar", cls: "text-muted", icon: <KeyRound /> },
};

export function SourceStatus({ status, className }: { status: SourceInfo["status"]; className?: string }) {
  const s = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-medium [&_svg]:size-3", s.cls, className)}>
      {s.icon}
      {s.label}
    </span>
  );
}
