"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Award, BookOpen, ChevronLeft, ChevronRight, Dumbbell, Info, ListChecks, NotebookPen, Settings2, Target, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useHydrated, useShowTrading, useToday } from "@/lib/store/hooks";
import { useMonthlyProgress } from "@/lib/progress/use-monthly";
import { countsInScore, AREA_HELP, type AreaResult, type MonthResult } from "@/lib/progress/monthly";
import { PIN_META, addMonths, monthLabel, monthOf, monthStart, nextTaskPin } from "@/lib/progress/pins";
import type { Mental } from "@/lib/sessions/log";
import { PROGRESS_AREAS } from "@/lib/appearance";
import type { ProgressArea } from "@/types/domain";
import { PageHeader } from "@/components/shell/page-header";
import { GlassPanel, PanelHeader, PageSkeleton } from "@/components/ui/panel";
import { ProgressRing } from "@/components/ui/progress-ring";
import { PinBadge } from "@/components/ui/pin-badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MedalPanel } from "@/components/iglu/medal";
import { MonthAgenda } from "./month-agenda";
import { ShareProgressButton } from "./share-dialog";

export const AREA_ICON: Record<ProgressArea, LucideIcon> = {
  tasks: ListChecks,
  goals: Target,
  gym: Dumbbell,
  reading: BookOpen,
  journal: NotebookPen,
};

const pct = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)}%`);

/** How far ahead a month can be planned. */
const AHEAD = 12;

export function ProgressView() {
  const hydrated = useHydrated();
  const history = useMonthlyProgress();
  const [sel, setSel] = useState<string | null>(null);

  const today = useToday();

  if (!hydrated || !history || !today) return <PageSkeleton />;
  const now = monthOf(today);
  const coming = Array.from({ length: AHEAD }, (_, i) => addMonths(now, AHEAD - i));
  const months = [...coming, ...history.map((h) => h.month)];
  const key = sel && months.includes(sel) ? sel : now;
  const at = months.indexOf(key);
  // null: a month that has not started, only to plan
  const month = history.find((h) => h.month === key) ?? null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Mi progreso"
        title="Progreso mensual"
        description="Cada mes empieza de cero, se mide con lo que registras y gana sus propios pines."
        actions={month && <ShareProgressButton month={month} />}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button size="icon-sm" variant="glass" aria-label="Mes anterior" disabled={at >= months.length - 1} onClick={() => setSel(months[at + 1])}>
          <ChevronLeft />
        </Button>
        <Select value={key} onChange={(e) => setSel(e.target.value)} aria-label="Mes" className="w-auto min-w-44 capitalize">
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
              {m === now ? " (en curso)" : ""}
            </option>
          ))}
        </Select>
        <Button size="icon-sm" variant="glass" aria-label="Mes siguiente" disabled={at <= 0} onClick={() => setSel(months[at - 1])}>
          <ChevronRight />
        </Button>
        {key !== now && (
          <Button size="sm" variant="glass" onClick={() => setSel(now)}>
            Volver a {monthLabel(now, { year: false })}
          </Button>
        )}
      </div>

      {month ? (
        <>
          <MonthHero month={month} />
          <section aria-label="Áreas" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {month.areas.map((a, i) => (
              <AreaCard key={a.id} area={a} index={i} mental={a.id === "journal" ? month.mental : null} />
            ))}
            {!month.areas.length && <p className="glass p-6 text-sm text-muted">Activa al menos un área en «Qué cuenta en tu progreso».</p>}
          </section>
        </>
      ) : (
        <ComingHero month={key} today={today} />
      )}

      <MonthAgenda month={key} today={today} />

      <MedalPanel now={now} />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <GlassPanel>
          <PanelHeader title="Evolución" subtitle="Progreso total de cada mes" icon={<TrendingUp />} />
          <MonthBars history={history} selected={key} onSelect={setSel} />
        </GlassPanel>
        <ProgressSettings />
      </div>

      <GlassPanel>
        <PanelHeader title="Tu colección de pines" subtitle="Un pin por mes, para siempre. Debajo, los pines de cada área." icon={<Award />} />
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {history.map((h) => (
            <li key={h.month}>
              <button
                type="button"
                onClick={() => setSel(h.month)}
                aria-pressed={h.month === key}
                className={cn("glass-inset flex w-full flex-col items-center gap-1.5 rounded-2xl p-3 text-center transition hover:border-white/15", h.month === key && "ring-1 ring-accent/50")}
              >
                <PinBadge tier={h.pin ?? "bronze"} locked={!h.pin} icon={Trophy} size={60} label={h.pin ? `${monthLabel(h.month)}: pin ${PIN_META[h.pin].name}` : `${monthLabel(h.month)}: sin pin`} />
                <span className="text-xs font-medium first-letter:uppercase">{monthLabel(h.month)}</span>
                <span className="text-[11px] text-muted">
                  {h.pin ? PIN_META[h.pin].name : "Sin pin"} · {pct(h.score)}
                  {h.current ? " · en curso" : ""}
                </span>
                <span className="flex flex-wrap justify-center gap-1" aria-hidden>
                  {h.areas
                    .filter((a) => a.pin)
                    .map((a) => (
                      <PinBadge key={a.id} tier={a.pin!} icon={AREA_ICON[a.id]} size={22} />
                    ))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </GlassPanel>
    </div>
  );
}

function ComingHero({ month, today }: { month: string; today: string }) {
  const left = Math.round((Date.parse(monthStart(month)) - Date.parse(today)) / 86_400_000);
  return (
    <GlassPanel aria-label="Mes por empezar">
      <p className="text-[11px] font-semibold tracking-[0.16em] text-accent uppercase">Por empezar</p>
      <h2 className="font-display text-2xl font-semibold tracking-tight first-letter:uppercase">{monthLabel(month)}</h2>
      <p className="mt-1 text-sm text-muted">
        {left === 1 ? "Empieza mañana" : `Faltan ${left} días`}. Deja listas tus tareas, objetivos y recordatorios. El porcentaje y el pin empiezan a contar el día 1.
      </p>
    </GlassPanel>
  );
}

function MonthHero({ month }: { month: MonthResult }) {
  const meta = month.pin ? PIN_META[month.pin] : null;
  const next = nextTaskPin(month.tasksDone);
  const left = month.daysInMonth - month.daysElapsed;
  return (
    <GlassPanel className="relative overflow-hidden" aria-label="Resumen del mes">
      <div className="pointer-events-none absolute -top-24 -right-16 size-80 rounded-full blur-3xl" style={{ background: `rgb(${meta?.color ?? "var(--accent)"} / 0.18)` }} aria-hidden />
      <div className="relative flex flex-col items-center gap-6 sm:flex-row">
        <ProgressRing value={month.score ?? 0} size={168} stroke={12}>
          <div className="text-center">
            <p className="font-display text-4xl font-semibold tabular-nums text-glow" data-testid="month-score">
              {pct(month.score)}
            </p>
            <p className="text-[11px] text-muted first-letter:uppercase">{monthLabel(month.month, { year: false })}</p>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="text-[11px] font-semibold tracking-[0.16em] uppercase" style={{ color: meta ? `rgb(${meta.color})` : undefined }}>
            {meta ? `Pin ${meta.name}` : "Sin pin todavía"}
          </p>
          <h2 className="font-display text-2xl font-semibold tracking-tight first-letter:uppercase">{monthLabel(month.month)}</h2>
          <p className="mt-1 text-sm text-muted">
            {month.current ? `En curso · ${left === 0 ? "último día" : `quedan ${left} ${left === 1 ? "día" : "días"}`}` : "Mes cerrado: este pin ya es tuyo."}
          </p>
          {month.score == null ? (
            <p className="mt-3 text-sm text-muted">Aún no hay nada que medir este mes. Completa tareas, entrenamientos o lectura.</p>
          ) : null}
          {month.current && (
            <p className="mt-3 text-sm">
              {month.tasksDone} {month.tasksDone === 1 ? "tarea completada" : "tareas completadas"} este mes.{" "}
              {next ? (
                <>
                  {next.left === 1 ? "Te falta 1" : `Te faltan ${next.left}`} para el pin{" "}
                  <span style={{ color: `rgb(${PIN_META[next.id].color})` }}>{PIN_META[next.id].name}</span>.
                </>
              ) : (
                "Tienes el pin más alto."
              )}
            </p>
          )}
        </div>
        <PinBadge tier={month.pin ?? "bronze"} locked={!month.pin} icon={Trophy} size={104} />
      </div>
    </GlassPanel>
  );
}

function AreaCard({ area, index, mental }: { area: AreaResult; index: number; mental: Mental | null }) {
  const Icon = AREA_ICON[area.id];
  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.3 }}
      className="glass flex flex-col gap-3 p-4"
      data-testid="area-card"
      aria-label={`${area.label}: ${pct(area.score)}`}
    >
      <header className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-xl border border-white/8 bg-white/[0.04] text-accent">
          <Icon className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-1.5 font-display text-[15px] font-semibold">
            {area.label}
            <span title={AREA_HELP[area.id]} className="text-muted" aria-label={AREA_HELP[area.id]}>
              <Info className="size-3.5" />
            </span>
          </h3>
          <p className="truncate text-xs text-muted">{area.detail}</p>
        </div>
        {area.pin ? <PinBadge tier={area.pin} icon={Icon} size={40} label={`${area.label}: pin ${PIN_META[area.pin].name}`} /> : null}
      </header>
      <div className="flex items-end justify-between gap-2">
        <span className="font-display text-3xl font-semibold tabular-nums">{pct(area.score)}</span>
        <span className="text-right text-[11px] text-muted">{!countsInScore(area.id) ? "No afecta al % del mes" : area.pin ? `Pin ${PIN_META[area.pin].name}${area.id === "gym" ? " (Gym Zone)" : ""}` : area.score == null ? "No cuenta este mes" : "Sin pin aún"}</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-valuenow={Math.round((area.score ?? 0) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`Progreso de ${area.label}`}>
        <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${(area.score ?? 0) * 100}%` }} transition={{ duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }} />
      </div>
      {mental && (
        <p className="flex items-center justify-between gap-2 border-t border-white/6 pt-3 text-xs" data-testid="month-mental">
          <span className="text-muted">{mental.label}</span>
          <span className="font-semibold tabular-nums">{mental.value}%</span>
        </p>
      )}
    </motion.article>
  );
}

/** One bar per month (single series: accent hue, no legend). Hover shows the value; click selects the month. */
function MonthBars({ history, selected, onSelect }: { history: MonthResult[]; selected: string; onSelect: (m: string) => void }) {
  const data = [...history].slice(0, 12).reverse();
  const [hover, setHover] = useState<string | null>(null);
  return (
    <div>
      <div className="relative flex h-48 items-end gap-1.5 border-b border-white/10 pt-6 sm:gap-2" role="list" aria-label="Progreso total por mes">
        {[0.25, 0.5, 0.75, 1].map((g) => (
          <div key={g} className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/[0.06]" style={{ bottom: `${g * 100}%` }} aria-hidden />
        ))}
        {data.map((h) => {
          const v = h.score ?? 0;
          const active = h.month === selected;
          const show = hover === h.month;
          return (
            <button
              key={h.month}
              type="button"
              role="listitem"
              onClick={() => onSelect(h.month)}
              onMouseEnter={() => setHover(h.month)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(h.month)}
              onBlur={() => setHover(null)}
              aria-label={`${monthLabel(h.month)}: ${pct(h.score)}${h.pin ? `, pin ${PIN_META[h.pin].name}` : ""}`}
              className="group relative flex h-full min-w-0 flex-1 flex-col justify-end outline-none"
            >
              {show && (
                <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-lg border border-white/10 bg-[rgb(var(--bg-2))] px-2 py-1 text-[11px] whitespace-nowrap shadow-lg">
                  <span className="capitalize">{monthLabel(h.month)}</span> · <span className="font-semibold">{pct(h.score)}</span>
                  {h.pin ? ` · ${PIN_META[h.pin].name}` : ""}
                </span>
              )}
              <motion.span
                className={cn("mx-auto block w-full max-w-10 rounded-t-[4px]", active ? "bg-accent" : "bg-accent/45 group-hover:bg-accent/70 group-focus-visible:bg-accent/70")}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max(v * 100, h.score == null ? 0 : 1.5)}%` }}
                transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-1.5 sm:gap-2" aria-hidden>
        {data.map((h) => (
          <span key={h.month} className={cn("min-w-0 flex-1 truncate text-center text-[10px] capitalize", h.month === selected ? "text-fg" : "text-muted")}>
            {monthLabel(h.month, { year: false }).slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  );
}

function ProgressSettings() {
  const trading = useShowTrading();
  const monthly = useAppStore((s) => s.settings.monthly);
  const setSettings = useAppStore((s) => s.setSettings);
  const set = (patch: Partial<typeof monthly>) => setSettings({ monthly: { ...monthly, ...patch } });
  return (
    <GlassPanel>
      <PanelHeader title="Qué cuenta en tu progreso" subtitle="Se aplica a todos los meses" icon={<Settings2 />} />
      <ul className="space-y-2.5">
        {PROGRESS_AREAS.filter((id) => countsInScore(id) && (trading || id !== "journal")).map((id) => {
          const Icon = AREA_ICON[id];
          return (
            <li key={id} className="flex items-center gap-3 text-sm">
              <Icon className="size-4 text-muted" />
              <span className="flex-1">{AREA_LABEL_SHORT[id]}</span>
              <Switch checked={monthly.areas[id]} onCheckedChange={(v) => set({ areas: { ...monthly.areas, [id]: v } })} aria-label={`Contar ${AREA_LABEL_SHORT[id]}`} />
            </li>
          );
        })}
      </ul>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/6 pt-4 text-xs">
        <label className="space-y-1.5">
          <span className="text-muted">Meta de gym (días/semana)</span>
          <Select value={monthly.gymPerWeek} onChange={(e) => set({ gymPerWeek: Number(e.target.value) })} aria-label="Meta de gym por semana">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </label>
        <label className="space-y-1.5">
          <span className="text-muted">Meta de lectura (días/semana)</span>
          <Select value={monthly.readingDaysPerWeek} onChange={(e) => set({ readingDaysPerWeek: Number(e.target.value) })} aria-label="Meta de lectura por semana">
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <p className="mt-3 text-[11px] text-muted">
        Pines por porcentaje: Bronce 25% · Plata 45% · Oro 65% · Platino 80% · Diamante 90% · Élite 97%. Un área sin nada que medir en el mes no cuenta. Los objetivos diarios nunca cambian el porcentaje del mes.
      </p>
    </GlassPanel>
  );
}

const AREA_LABEL_SHORT: Record<ProgressArea, string> = {
  tasks: "Tareas",
  goals: "Objetivos diarios",
  gym: "Gym",
  reading: "Lectura",
  journal: "Días tradeados",
};
