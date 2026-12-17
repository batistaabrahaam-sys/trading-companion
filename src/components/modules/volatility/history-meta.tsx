"use client";

import type { DayClass, DayRecord } from "@/lib/volatility/types";
import { cn } from "@/lib/utils";

/**
 * Sequential purple scale for the Volatility History treemap. One hue, four
 * steps, lightness and chroma rising with the class, so "more volatile" always
 * reads as "brighter". White text stays legible on every step (≥ 3.3:1), and
 * every block also prints its percentile, so the class never depends on color alone.
 */
export const DAY_CLASS: Record<DayClass, { label: string; range: string; color: string; hint: string }> = {
  low: { label: "Baja", range: "< P33", color: "#2f2350", hint: "Tercio inferior del último año" },
  normal: { label: "Normal", range: "P33–P67", color: "#503b91", hint: "Tercio central del último año" },
  high: { label: "Alta", range: "P67–P90", color: "#7c54de", hint: "Tercio superior, por debajo del P90" },
  extreme: { label: "Extrema", range: "≥ P90", color: "#bc63ff", hint: "10 % de sesiones con más rango del último año" },
};
/** Sessions with fewer hourly bars than this are holiday or early-close sessions (a full NQ session has 23). */
export const SHORT_SESSION_HOURS = 20;

export const DAY_CLASS_ORDER: DayClass[] = ["low", "normal", "high", "extreme"];

/** Cut-offs of the four classes on the 0–100 percentile axis. */
const STOPS: [DayClass, number, number][] = [
  ["low", 0, 100 / 3],
  ["normal", 100 / 3, 200 / 3],
  ["high", 200 / 3, 90],
  ["extreme", 90, 100],
];

export function ClassChip({ cls, className }: { cls: DayClass; className?: string }) {
  const m = DAY_CLASS[cls];
  return (
    <span
      className={cn("inline-flex h-6 items-center gap-1.5 rounded-full border border-white/15 px-2 text-[11px] font-semibold text-white", className)}
      style={{ background: m.color }}
    >
      {m.label}
      <span className="font-normal text-white/75">{m.range}</span>
    </span>
  );
}

/** Horizontal percentile scale in the class colors, with an optional marker. Doubles as the legend. */
export function PurpleScale({ value, label, className, showTicks = true }: { value?: number | null; label: string; className?: string; showTicks?: boolean }) {
  const has = value != null && Number.isFinite(value);
  return (
    <div className={cn("space-y-1", className)}>
      <div
        className="relative flex h-2.5 overflow-visible rounded-full"
        role={has ? "meter" : "img"}
        aria-label={label}
        aria-valuemin={has ? 0 : undefined}
        aria-valuemax={has ? 100 : undefined}
        aria-valuenow={has ? Math.round(value!) : undefined}
      >
        {STOPS.map(([cls, from, to], i) => (
          <span
            key={cls}
            className={cn("h-full", i === 0 && "rounded-l-full", i === STOPS.length - 1 && "rounded-r-full")}
            style={{ width: `${to - from}%`, background: DAY_CLASS[cls].color, marginLeft: i ? 1 : 0 }}
          />
        ))}
        {has && (
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#05080f] bg-white shadow"
            style={{ left: `${Math.min(100, Math.max(0, value!))}%` }}
          />
        )}
      </div>
      {showTicks && (
        <div className="relative h-3 text-[10px] text-muted tabular-nums">
          {[0, 33, 67, 90, 100].map((t) => (
            <span key={t} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${t}%` }}>
              P{t}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ClassLegend({ className }: { className?: string }) {
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]", className)} aria-label="Leyenda de colores">
      {DAY_CLASS_ORDER.map((c) => (
        <li key={c} className="flex items-center gap-1.5" title={DAY_CLASS[c].hint}>
          <span className="size-3 rounded-[3px] border border-white/15" style={{ background: DAY_CLASS[c].color }} />
          <span className="font-medium text-fg">{DAY_CLASS[c].label}</span>
          <span className="text-muted">{DAY_CLASS[c].range}</span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------ grouping ------------------------------ */

export type Grouping = "none" | "week" | "month";
export type Period = 5 | 10 | 20 | 30 | 90;

const utc = (iso: string) => new Date(`${iso}T12:00:00Z`);
const monthFmt = new Intl.DateTimeFormat("es", { month: "long", year: "numeric", timeZone: "UTC" });
const dayMonthFmt = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayFmt = new Intl.DateTimeFormat("es", { weekday: "short", timeZone: "UTC" });
const longFmt = new Intl.DateTimeFormat("es", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export const fmtShortDay = (iso: string) => dayMonthFmt.format(utc(iso)).replace(".", "");
export const fmtWeekday = (iso: string) => weekdayFmt.format(utc(iso)).replace(".", "");
export const fmtLongDay = (iso: string) => {
  const s = longFmt.format(utc(iso));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** Monday of the session's week (sessions are Monday–Friday). */
function weekKey(iso: string) {
  const d = utc(iso);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export interface DayGroup {
  key: string;
  label: string;
  days: DayRecord[];
}

/** Groups the given sessions (any order) newest group first. */
export function groupDays(days: DayRecord[], by: Grouping): DayGroup[] {
  if (by === "none") return [{ key: "all", label: "Todas", days }];
  const map = new Map<string, DayRecord[]>();
  for (const d of days) {
    const k = by === "week" ? weekKey(d.date) : d.date.slice(0, 7);
    const list = map.get(k);
    if (list) list.push(d);
    else map.set(k, [d]);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([key, list]) => {
      const m = monthFmt.format(utc(`${key.slice(0, 7)}-15`));
      return { key, label: by === "week" ? `Semana del ${fmtShortDay(key)}` : m.charAt(0).toUpperCase() + m.slice(1), days: list };
    });
}

export const meanRange = (days: DayRecord[]) => (days.length ? days.reduce((s, d) => s + d.range, 0) / days.length : null);
