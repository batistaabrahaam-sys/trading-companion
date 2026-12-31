"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bell, ChevronLeft, ChevronRight, Dumbbell, ListChecks, NotebookPen, Plus, StickyNote, Target, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { allow } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useToday, useShowTrading } from "@/lib/store/hooks";
import { buildCalendar, type DayItem, type DayItemKind } from "@/lib/calendar/day-items";
import { addMonths, monthLabel, monthOf, monthStart } from "@/lib/progress/pins";
import { addDaysKey, formatDayKey, weekdayOfKey } from "@/lib/time";
import type { ISODate } from "@/types/domain";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { CheckButton } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const KIND: Record<DayItemKind, { label: string; icon: LucideIcon; color: string; href?: string }> = {
  note: { label: "Nota", icon: StickyNote, color: "246 196 70", href: "/app/notes" },
  reminder: { label: "Recordatorio", icon: Bell, color: "var(--cyan)", href: "/app/routines" },
  task: { label: "Tarea", icon: ListChecks, color: "var(--blue)" },
  goal: { label: "Objetivo", icon: Target, color: "var(--emerald)" },
  gym: { label: "Gym", icon: Dumbbell, color: "var(--orange)", href: "/app/gym" },
  recap: { label: "Trading", icon: NotebookPen, color: "var(--violet)", href: "/app/recap" },
};
const LEGEND: DayItemKind[] = ["task", "goal", "note", "gym", "recap"];
const WEEKDAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** The 6 x 7 days shown for a month, starting on the user's first weekday. */
function gridDays(month: string, weekStartsOn: 0 | 1): ISODate[] {
  const first = monthStart(month);
  const lead = (weekdayOfKey(first) - weekStartsOn + 7) % 7;
  const start = addDaysKey(first, -lead);
  return Array.from({ length: 42 }, (_, i) => addDaysKey(start, i));
}

export function CalendarView() {
  const hydrated = useHydrated();
  const today = useToday();
  const tasks = useCollection("tasks");
  const goals = useCollection("goals");
  const notes = useCollection("notes");
  const reminders = useCollection("reminders");
  const workouts = useCollection("gymWorkouts");
  const trading = useShowTrading();
  const recaps = useCollection("recaps");
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<ISODate | null>(null);

  const shown = month ?? (today ? monthOf(today) : null);
  const days = useMemo(() => (shown ? gridDays(shown, weekStartsOn) : []), [shown, weekStartsOn]);
  const items = useMemo(
    () => buildCalendar({ tasks, goals, notes, reminders, workouts, recaps, tz, weekStartsOn }, days),
    [tasks, goals, notes, reminders, workouts, recaps, tz, weekStartsOn, days],
  );

  if (!hydrated || !today || !shown) return <PageSkeleton />;
  const day = selected ?? (monthOf(today) === shown ? today : monthStart(shown));
  const go = (n: number) => {
    const m = addMonths(shown, n);
    setMonth(m);
    setSelected(monthOf(today) === m ? today : monthStart(m));
  };
  const headers = Array.from({ length: 7 }, (_, i) => WEEKDAYS[(i + weekStartsOn) % 7]);

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Calendario" title="Tu calendario" description={`Tareas, objetivos, recordatorios de notas${trading ? ", entrenamientos y trading" : " y entrenamientos"} de cada día.`} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <GlassPanel className="p-3 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <Button size="icon-sm" variant="glass" aria-label="Mes anterior" onClick={() => go(-1)}>
              <ChevronLeft />
            </Button>
            <h2 className="min-w-0 flex-1 text-center font-display text-lg font-semibold capitalize" data-testid="calendar-month">
              {monthLabel(shown, { year: true })}
            </h2>
            <Button size="icon-sm" variant="glass" aria-label="Mes siguiente" onClick={() => go(1)}>
              <ChevronRight />
            </Button>
            <Button
              size="sm"
              variant="glass"
              onClick={() => {
                setMonth(monthOf(today));
                setSelected(today);
              }}
            >
              Hoy
            </Button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold tracking-wide text-muted uppercase sm:text-[11px]">
            {headers.map((h) => (
              <span key={h} className="py-1">
                {h}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`Días de ${monthLabel(shown, { year: true })}`}>
            {days.map((d) => {
              const list = items.get(d) ?? [];
              const kinds = [...new Set(list.filter((i) => !i.minor).map((i) => i.kind))];
              const out = monthOf(d) !== shown;
              const isToday = d === today;
              const isSel = d === day;
              const pending = list.filter((i) => (i.kind === "task" || i.kind === "goal") && !i.done).length;
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  aria-selected={isSel}
                  aria-label={`${formatDayKey(d, { weekday: "long", day: "numeric", month: "long" })}: ${list.length ? `${list.length} elementos` : "nada"}`}
                  onClick={() => {
                    setSelected(d);
                    if (out) setMonth(monthOf(d));
                  }}
                  className={cn(
                    "relative flex aspect-square min-h-11 flex-col items-center justify-start rounded-xl border p-1 text-xs transition-colors sm:aspect-auto sm:h-20 sm:items-start sm:p-2",
                    isSel ? "border-accent/60 bg-accent/12" : "border-transparent hover:bg-white/5",
                    out && "opacity-40",
                  )}
                >
                  <span className={cn("grid size-6 place-items-center rounded-full tabular-nums", isToday && "bg-accent font-semibold text-white")}>{Number(d.slice(8))}</span>
                  <span className="mt-auto flex flex-wrap justify-center gap-0.5 sm:justify-start">
                    {kinds.slice(0, 4).map((k) => (
                      <span key={k} className="size-1.5 rounded-full sm:size-2" style={{ background: `rgb(${KIND[k].color})` }} />
                    ))}
                  </span>
                  {pending > 0 && <span className="absolute top-1.5 right-2 hidden text-[10px] text-muted tabular-nums sm:block">{pending}</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
            {LEGEND.filter((k) => trading || k !== "recap").map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                <span className="size-2 rounded-full" style={{ background: `rgb(${KIND[k].color})` }} /> {KIND[k].label}
              </span>
            ))}
          </div>
        </GlassPanel>

        <DayPanel day={day} list={items.get(day) ?? []} />
      </div>
    </div>
  );
}

function DayPanel({ day, list }: { day: ISODate; list: DayItem[] }) {
  const toggleTask = useAppStore((s) => s.toggleTask);
  const update = useAppStore((s) => s.update);
  const create = useAppStore((s) => s.create);
  const [title, setTitle] = useState("");

  const add = () => {
    const t = title.trim();
    if (!t || !allow("tasks")) return;
    create("tasks", {
      title: t,
      priority: "medium",
      category: "General",
      scope: "daily",
      dueDate: day,
      recurrence: { type: "none" },
      target: 1,
      notes: "",
      completedAt: null,
      completions: [],
      status: "active",
      progress: {},
    });
    setTitle("");
    toast.success("Tarea añadida a este día");
  };

  return (
    <GlassPanel className="h-fit" data-testid="calendar-day">
      <h3 className="font-display text-base font-semibold capitalize">{formatDayKey(day, { weekday: "long", day: "numeric", month: "long" })}</h3>
      <p className="mb-3 text-xs text-muted">{list.length ? `${list.length} ${list.length === 1 ? "elemento" : "elementos"}` : "Nada para este día"}</p>

      {list.length ? (
        <ul className="space-y-1.5">
          {list.map((it) => {
            const meta = KIND[it.kind];
            const Icon = meta.icon;
            const checkable = it.kind === "task" || it.kind === "goal";
            return (
              <li key={`${it.kind}-${it.id}-${it.time ?? ""}`} className="flex items-center gap-2.5 rounded-xl px-2 py-1.5 hover:bg-white/4">
                {checkable ? (
                  <CheckButton
                    checked={!!it.done}
                    label={it.title}
                    onChange={() => (it.kind === "task" ? toggleTask(it.id, day) : update("goals", it.id, { done: !it.done }))}
                  />
                ) : (
                  <span className="grid size-5 shrink-0 place-items-center" style={{ color: `rgb(${meta.color})` }}>
                    <Icon className="size-4" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  {meta.href ? (
                    <Link href={meta.href} className="block truncate text-sm hover:underline">
                      {it.title}
                    </Link>
                  ) : (
                    <p className={cn("truncate text-sm", it.done && "text-muted line-through")}>{it.title}</p>
                  )}
                  <p className="text-[11px] text-muted">
                    <span style={{ color: `rgb(${meta.color})` }}>{meta.label}</span>
                    {it.time ? ` · ${it.time}` : ""}
                    {it.kind === "gym" || it.kind === "recap" ? " · hecho" : ""}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState compact icon={<ListChecks />} title="Día libre" description="Añade una tarea con fecha para este día." />
      )}

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nueva tarea para este día" aria-label="Nueva tarea para este día" className="min-w-0 flex-1" />
        <Button type="submit" variant="primary" size="icon" aria-label="Añadir tarea" disabled={!title.trim()}>
          <Plus />
        </Button>
      </form>
    </GlassPanel>
  );
}

