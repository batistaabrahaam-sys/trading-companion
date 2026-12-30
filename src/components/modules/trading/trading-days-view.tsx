"use client";

import { useState } from "react";
import { CalendarRange, Check, ChevronLeft, ChevronRight, LineChart, Minus, Plus, Target } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useHydrated, useToday } from "@/lib/store/hooks";
import { addMonths, monthEnd, monthLabel, monthOf, monthStart } from "@/lib/progress/pins";
import { addDaysKey, formatDayKey, weekdayOfKey, weekKeys, WEEKDAYS_LONG, WEEKDAYS_SHORT } from "@/lib/time";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Segmented } from "@/components/ui/segmented";
import { EventCards } from "@/components/iglu/events";
import { RankingPanel, money } from "@/components/ranking/ranking-panel";
import { tradingOf } from "@/lib/ranking/compute";
import { TradeDayDialog } from "./day-dialog";
import { cn } from "@/lib/utils";

const DEFAULT_GOAL = 15;
const OUTCOME = { tp: "TP", sl: "SL", be: "break even" } as const;
/** fits in a calendar cell */
const short = (n: number) => `${n < 0 ? "−" : "+"}${Math.abs(n) >= 10_000 ? `${Math.round(Math.abs(n) / 1000)}k` : Math.round(Math.abs(n))}`;
const days = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

/** Counter of days traded, with a monthly goal the user sets. Days are marked by hand. */
export function TradingDaysView() {
  const hydrated = useHydrated();
  const today = useToday();
  const { days: traded, goal, results } = useAppStore((s) => s.settings.trading);
  const ws = useAppStore((s) => s.settings.weekStartsOn);
  const setSettings = useAppStore((s) => s.setSettings);
  const [tab, setTab] = useState<"days" | "ranking">("days");
  const [editing, setEditing] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  if (!hydrated || !today) return <PageSkeleton />;

  const current = monthOf(today);
  const month = picked ?? current;
  const set = new Set(traded);
  const count = traded.filter((d) => monthOf(d) === month).length;
  const setGoal = (g: number | null) => setSettings({ trading: { days: traded, results, goal: g == null ? null : Math.min(31, Math.max(1, g)) } });

  const first = monthStart(month);
  const last = monthEnd(month);
  const lead = (weekdayOfKey(first) - ws + 7) % 7;
  const grid = Array.from({ length: Number(last.slice(8)) }, (_, i) => addDaysKey(first, i));
  const week = weekKeys(today, ws);
  const inWeek = traded.filter((d) => d >= week[0] && d <= week[6]).length;
  const inYear = traded.filter((d) => d.slice(0, 4) === today.slice(0, 4)).length;
  const didToday = set.has(today);
  const m = tradingOf({ days: traded, goal, results }, month);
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
        description="Marca los días que operas, anota si salió TP o SL y sigue tu mes."
        actions={
          <Button variant={didToday ? "glass" : "primary"} aria-pressed={didToday} data-testid="traded-today" onClick={() => setEditing(today)}>
            <Check /> {didToday ? "Editar hoy" : "Marcar hoy"}
          </Button>
        }
      />
      <Segmented<"days" | "ranking">
        className="mb-4"
        value={tab}
        onChange={setTab}
        options={[
          { value: "days", label: <span className="whitespace-nowrap">Mis días</span> },
          { value: "ranking", label: "Ranking" },
        ]}
      />
      <TradeDayDialog day={editing} onClose={() => setEditing(null)} />
      {tab === "ranking" ? <RankingPanel area="trading" /> : <EventCards area="trading" className="mb-4" />}
      <div className={cn("grid gap-4 xl:grid-cols-[1fr_1.3fr]", tab !== "days" && "hidden")}>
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

          <GlassPanel data-testid="trading-month">
            <PanelHeader title="Resultados del mes" icon={<LineChart />} />
            {m.wins + m.losses === 0 && !m.profit ? (
              <p className="text-sm text-muted">Toca un día del calendario y anota si salió TP o SL y cuánto ganaste o perdiste.</p>
            ) : (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
                {[
                  ["Profit", money(m.profit), m.profit > 0 ? "text-emerald" : m.profit < 0 ? "text-danger" : ""],
                  ["TP y SL", `${m.wins} y ${m.losses}`, ""],
                  ["Mejor racha de victorias", m.winStreak, ""],
                  ["Días tradeados seguidos", m.streak, ""],
                ].map(([label, n, tone]) => (
                  <div key={label} className="flex flex-col-reverse justify-end">
                    <dt className="text-xs text-muted">{label}</dt>
                    <dd className={cn("font-display text-2xl font-semibold tabular-nums", tone)}>{n}</dd>
                  </div>
                ))}
              </dl>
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
            subtitle="Toca un día para anotar cómo te fue"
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
              const r = results[d];
              const good = r?.outcome === "tp" || (!r?.outcome && (r?.profit ?? 0) > 0);
              const lost = r?.outcome === "sl" || (!r?.outcome && (r?.profit ?? 0) < 0);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={d > today}
                  aria-pressed={on}
                  aria-label={`${formatDayKey(d, { weekday: "long", day: "numeric", month: "long" })}${on ? `, operé${r?.outcome ? `, ${OUTCOME[r.outcome]}` : ""}${r?.profit ? `, ${money(r.profit)}` : ""}` : ""}`}
                  onClick={() => setEditing(d)}
                  style={i === 0 ? { gridColumnStart: lead + 1 } : undefined}
                  className={cn(
                    "flex h-12 min-w-0 flex-col items-center justify-center rounded-xl border text-sm tabular-nums transition-colors sm:h-14",
                    on ? cn("font-semibold text-black", good ? "border-emerald bg-emerald" : lost ? "border-danger bg-danger" : "border-accent bg-accent") : "border-white/8 bg-white/[0.03] hover:border-accent/50",
                    d === today && !on && "border-accent/60 text-accent",
                    d > today && "opacity-35",
                  )}
                >
                  {Number(d.slice(8))}
                  {r?.profit ? <span className="max-w-full truncate px-0.5 text-[9px] leading-tight font-medium sm:text-[11px]">{short(r.profit)}</span> : null}
                </button>
              );
            })}
          </div>
        </GlassPanel>
      </div>
    </div>
  );
}
