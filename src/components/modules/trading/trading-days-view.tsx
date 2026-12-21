"use client";

import { useState } from "react";
import { CalendarRange, Check, ChevronLeft, ChevronRight, Minus, Plus, Target } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useHydrated, useToday } from "@/lib/store/hooks";
import { addMonths, monthEnd, monthLabel, monthOf, monthStart } from "@/lib/progress/pins";
import { addDaysKey, formatDayKey, weekdayOfKey, weekKeys, WEEKDAYS_LONG, WEEKDAYS_SHORT } from "@/lib/time";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { ProgressRing } from "@/components/ui/progress-ring";
import { cn } from "@/lib/utils";

const DEFAULT_GOAL = 15;
const days = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

/** Counter of days traded, with a monthly goal the user sets. Days are marked by hand. */
export function TradingDaysView() {
  const hydrated = useHydrated();
  const today = useToday();
  const { days: traded, goal } = useAppStore((s) => s.settings.trading);
  const ws = useAppStore((s) => s.settings.weekStartsOn);
  const toggle = useAppStore((s) => s.toggleTradedDay);
  const setSettings = useAppStore((s) => s.setSettings);
  const [picked, setPicked] = useState<string | null>(null);

  if (!hydrated || !today) return <PageSkeleton />;

  const current = monthOf(today);
  const month = picked ?? current;
  const set = new Set(traded);
  const count = traded.filter((d) => monthOf(d) === month).length;
  const setGoal = (g: number | null) => setSettings({ trading: { days: traded, goal: g == null ? null : Math.min(31, Math.max(1, g)) } });

  const first = monthStart(month);
  const last = monthEnd(month);
  const lead = (weekdayOfKey(first) - ws + 7) % 7;
  const grid = Array.from({ length: Number(last.slice(8)) }, (_, i) => addDaysKey(first, i));
  const week = weekKeys(today, ws);
  const inWeek = traded.filter((d) => d >= week[0] && d <= week[6]).length;
  const inYear = traded.filter((d) => d.slice(0, 4) === today.slice(0, 4)).length;
  const didToday = set.has(today);
  const left = goal == null ? 0 : Math.max(0, goal - count);
  // weekdays still available this month, counting today if it is not marked yet
  const weekdaysLeft = month === current ? grid.filter((d) => d >= today && !set.has(d) && weekdayOfKey(d) >= 1 && weekdayOfKey(d) <= 5).length : 0;

  const message =
    goal == null
      ? "Ponte un objetivo para ver cuánto te falta."
      : left === 0
        ? month === current
          ? "Objetivo del mes cumplido."
          : "Cumpliste el objetivo de ese mes."
        : month === current
          ? `Te ${left === 1 ? "falta" : "faltan"} ${days(left)}. ${weekdaysLeft === 1 ? "Queda 1 día" : `Quedan ${weekdaysLeft} días`} de lunes a viernes.`
          : `Faltaron ${days(left)} para el objetivo.`;

  return (
    <div>
      <PageHeader
        eyebrow="Mi trading"
        title="Días tradeados"
        description="Marca los días que operas y síguelos contra tu objetivo mensual."
        actions={
          <Button variant={didToday ? "glass" : "primary"} aria-pressed={didToday} data-testid="traded-today" onClick={() => toggle(today)}>
            <Check /> {didToday ? "Hoy operé" : "Marcar hoy"}
          </Button>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          <GlassPanel>
            <div className="flex flex-wrap items-center gap-5">
              <ProgressRing value={goal ? count / goal : 0} size={148} stroke={10}>
                <div className="text-center">
                  <p className="font-display text-4xl leading-none font-semibold tabular-nums" data-testid="traded-count">
                    {count}
                  </p>
                  <p className="mt-1 text-xs text-muted">{goal == null ? (count === 1 ? "día" : "días") : `de ${days(goal)}`}</p>
                </div>
              </ProgressRing>
              <div className="min-w-0 flex-1 basis-40">
                <p className="font-display text-lg font-semibold capitalize">{monthLabel(month, { year: true })}</p>
                <p className="mt-1 text-sm text-muted">{message}</p>
              </div>
            </div>
          </GlassPanel>

          <GlassPanel>
            <PanelHeader title="Objetivo mensual" icon={<Target />} subtitle="Días que quieres operar cada mes" />
            {goal == null ? (
              <Button variant="primary" onClick={() => setGoal(DEFAULT_GOAL)}>
                <Plus /> Poner objetivo
              </Button>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <Button size="icon" variant="glass" aria-label="Un día menos" disabled={goal <= 1} onClick={() => setGoal(goal - 1)}>
                  <Minus />
                </Button>
                <p className="min-w-20 text-center" aria-live="polite">
                  <span className="font-display text-3xl font-semibold tabular-nums" data-testid="traded-goal">
                    {goal}
                  </span>
                  <span className="ml-1.5 text-sm text-muted">{goal === 1 ? "día" : "días"}</span>
                </p>
                <Button size="icon" variant="glass" aria-label="Un día más" disabled={goal >= 31} onClick={() => setGoal(goal + 1)}>
                  <Plus />
                </Button>
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setGoal(null)}>
                  Quitar objetivo
                </Button>
              </div>
            )}
          </GlassPanel>

          <GlassPanel>
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[
                ["Esta semana", inWeek],
                ["Este año", inYear],
                ["Total", traded.length],
              ].map(([label, n]) => (
                <div key={label}>
                  <dd className="font-display text-2xl font-semibold tabular-nums">{n}</dd>
                  <dt className="text-[11px] text-muted">{label}</dt>
                </div>
              ))}
            </dl>
          </GlassPanel>
        </div>

        <GlassPanel>
          <PanelHeader
            title={<span className="capitalize">{monthLabel(month, { year: true })}</span>}
            icon={<CalendarRange />}
            subtitle="Toca un día para marcarlo o quitarlo"
            action={
              <>
                <Button size="icon-sm" variant="ghost" aria-label="Mes anterior" onClick={() => setPicked(addMonths(month, -1))}>
                  <ChevronLeft />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Mes siguiente" disabled={month >= current} onClick={() => setPicked(addMonths(month, 1))}>
                  <ChevronRight />
                </Button>
              </>
            }
          />
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, i) => (i + ws) % 7).map((wd) => (
              <span key={wd} className="pb-1 text-center text-[11px] font-medium text-muted">
                <abbr title={WEEKDAYS_LONG[wd]} className="no-underline">
                  {WEEKDAYS_SHORT[wd]}
                </abbr>
              </span>
            ))}
            {grid.map((d, i) => {
              const on = set.has(d);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={d > today}
                  aria-pressed={on}
                  aria-label={`${formatDayKey(d, { weekday: "long", day: "numeric", month: "long" })}${on ? ", operé" : ""}`}
                  onClick={() => toggle(d)}
                  style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                  className={cn(
                    "grid h-11 place-items-center rounded-xl border text-sm tabular-nums transition-colors sm:h-14",
                    on ? "border-accent bg-accent font-semibold text-black" : "border-white/8 bg-white/[0.03] hover:border-accent/50",
                    d === today && !on && "border-accent/60 text-accent",
                    d > today && "opacity-35",
                  )}
                >
                  {Number(d.slice(8))}
                </button>
              );
            })}
          </div>
        </GlassPanel>
      </div>
    </div>
  );
}
