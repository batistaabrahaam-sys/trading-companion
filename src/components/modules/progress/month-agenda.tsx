"use client";

import { useMemo, useState } from "react";
import { CalendarDays, CalendarPlus, Plus, Repeat } from "lucide-react";
import { toast } from "sonner";
import { allow } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { createdDay, isRecurring, isSuspended, useCollection, useShowTrading } from "@/lib/store/hooks";
import { buildCalendar, type DayItem } from "@/lib/calendar/day-items";
import { monthEnd, monthLabel, monthOf, monthStart, type MonthKey } from "@/lib/progress/pins";
import { addDaysKey, dayKey, formatDayKey } from "@/lib/time";
import type { ISODate, Task } from "@/types/domain";
import { KIND } from "@/components/modules/calendar/calendar-view";
import { Button } from "@/components/ui/button";
import { CheckButton } from "@/components/ui/checkbox";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, GlassPanel, PanelHeader } from "@/components/ui/panel";
import { cn } from "@/lib/utils";

const FEW = 8;
const daysOf = (m: MonthKey): ISODate[] => Array.from({ length: Number(monthEnd(m).slice(8)) }, (_, i) => addDaysKey(monthStart(m), i));

/**
 * A one-off task is in a single month, the same one that counts it in the score: where it was done
 * or, while pending, where it is due. Done in another month than its due date, the due date gives way.
 */
const inOneMonth = (t: Task, tz: string): Task => (t.dueDate && t.completedAt && monthOf(dayKey(new Date(t.completedAt), tz)) !== monthOf(t.dueDate) ? { ...t, dueDate: null } : t);

/** Everything of a month, by day: what was done in a past one, what is planned in a coming one. */
export function MonthAgenda({ month, today, only }: { month: MonthKey; today: ISODate; only?: "tasks" }) {
  const tasks = useCollection("tasks");
  const goals = useCollection("goals");
  const notes = useCollection("notes");
  const reminders = useCollection("reminders");
  const workouts = useCollection("gymWorkouts");
  const recaps = useCollection("recaps");
  const trading = useShowTrading() && !only;
  const traded = useAppStore((s) => s.settings.trading.days);
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const { toggleTask, update } = useAppStore.getState();
  const [all, setAll] = useState(false);
  const current = month === monthOf(today);
  const past = month < monthOf(today);

  const { days, repeated, undated } = useMemo(() => {
    const keys = daysOf(month);
    const none = { goals: [], notes: [], reminders: [], workouts: [], recaps: [], tz, weekStartsOn };
    const map = buildCalendar({ ...none, tasks: tasks.filter((t) => !isRecurring(t)).map((t) => inOneMonth(t, tz)), ...(only ? null : { goals, notes, reminders, workouts, recaps }) }, keys);
    if (trading) for (const d of traded) if (!recaps.some((r) => r.date === d)) map.get(d)?.push({ kind: "recap", id: `t${d}`, title: "Día tradeado", done: true });
    // what repeats would fill every day: it goes once, with how many times
    const repeated = tasks.filter(isRecurring).flatMap((t) => {
      const times = [...buildCalendar({ ...none, tasks: [t] }, keys).values()].flat();
      const done = times.filter((x) => x.done).length;
      return times.length && (!past || done) ? [{ id: t.id, title: t.title, total: times.length, done }] : [];
    });
    return {
      days: keys.map((day) => ({ day, items: map.get(day)!.filter((i) => !i.minor) })).filter((d) => d.items.length),
      repeated,
      undated: tasks.filter((t) => !isRecurring(t) && !isSuspended(t) && !t.dueDate && !t.completedAt && monthOf(createdDay(t, tz)) === month),
    };
  }, [tasks, goals, notes, reminders, workouts, recaps, trading, traded, tz, weekStartsOn, month, past, only]);

  // the current month opens on today, with the last days before it when there is room
  const next = days.findIndex((d) => d.day >= today);
  const start = current ? Math.max(0, Math.min(next < 0 ? days.length : next, days.length - FEW)) : 0;
  const shown = all ? days : days.slice(start, start + FEW);
  const count = days.reduce((n, d) => n + d.items.length, 0) + undated.length + repeated.length;
  const name = monthLabel(month, { year: false });
  const row = (i: DayItem, day: ISODate) => {
    const meta = KIND[i.kind];
    const Icon = meta.icon;
    return (
      <li key={`${i.kind}-${i.id}-${i.time ?? ""}`} className="flex items-center gap-2.5 py-1">
        {i.kind === "task" || i.kind === "goal" ? (
          <CheckButton checked={!!i.done} label={i.title} onChange={() => (i.kind === "task" ? toggleTask(i.id, day) : update("goals", i.id, { done: !i.done }))} />
        ) : (
          <span className="grid size-5 shrink-0 place-items-center" style={{ color: `rgb(${meta.color})` }}>
            <Icon className="size-4" />
          </span>
        )}
        <span className={cn("min-w-0 flex-1 truncate text-sm", i.done && (i.kind === "task" || i.kind === "goal") && "text-muted line-through")}>{i.title}</span>
        <span className="shrink-0 text-[11px]" style={{ color: `rgb(${meta.color})` }}>
          {i.time ?? meta.label}
        </span>
      </li>
    );
  };

  return (
    <GlassPanel data-testid="month-agenda">
      <PanelHeader title={only ? `Tareas de ${name}` : month > monthOf(today) ? `Planificado para ${name}` : `Todo lo de ${name}`} subtitle={only ? undefined : "Tareas, objetivos, notas con aviso, entrenos y trading"} icon={<CalendarDays />} />
      {!past && <AddForm key={month} month={month} first={current ? today : monthStart(month)} only={only} />}
      {!count && <EmptyState compact icon={<CalendarPlus />} title={past ? "No hay nada registrado" : "Todavía no hay nada"} description={past ? undefined : `Añade arriba lo primero de ${name}.`} />}
      {repeated.length > 0 && (
        <section className="mb-4 rounded-2xl border border-white/8 p-3.5">
          <h3 className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-muted">
            <Repeat className="size-3.5" /> Se repiten
          </h3>
          <ul>
            {repeated.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-1 text-sm">
                <span className="truncate">{r.title}</span>
                <span className="shrink-0 text-xs text-muted tabular-nums">{month > monthOf(today) ? `${r.total} ${r.total === 1 ? "vez" : "veces"}` : `${r.done} de ${r.total}`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-x-8 gap-y-4 md:grid-cols-2">
        {undated.length > 0 && (
          <section>
            <h3 className="border-b border-white/6 pb-1.5 text-xs font-semibold text-muted">Sin fecha</h3>
            <ul className="mt-1">{undated.map((t) => row({ kind: "task", id: t.id, title: t.title }, today))}</ul>
          </section>
        )}
        {shown.map(({ day, items }) => (
          <section key={day}>
            <h3 className={cn("border-b border-white/6 pb-1.5 text-xs font-semibold first-letter:uppercase", day === today ? "text-accent" : "text-muted")}>{formatDayKey(day, { weekday: "long", day: "numeric" })}</h3>
            <ul className="mt-1">{items.map((i) => row(i, day))}</ul>
          </section>
        ))}
      </div>
      {days.length > FEW && (
        <Button size="sm" className="mt-4" onClick={() => setAll((v) => !v)}>
          {all ? "Ver menos" : `Ver los ${days.length} días`}
        </Button>
      )}
    </GlassPanel>
  );
}

type What = "tasks" | "goals" | "reminders";

function AddForm({ month, first, only }: { month: MonthKey; first: ISODate; only?: "tasks" }) {
  const create = useAppStore((s) => s.create);
  const [what, setWhat] = useState<What>("tasks");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(first);
  const [time, setTime] = useState("09:00");
  const ok = !!title.trim() && date >= first && date <= monthEnd(month) && (what !== "reminders" || !!time);
  const add = () => {
    const t = title.trim();
    if (what === "tasks") {
      if (!allow("tasks")) return;
      create("tasks", { title: t, priority: "medium", category: "General", scope: "daily", dueDate: date, recurrence: { type: "none" }, target: 1, notes: "", completedAt: null, completions: [], status: "active", progress: {} });
    } else if (what === "goals") create("goals", { date, text: t, done: false });
    else create("reminders", { title: t, time, repeat: "once", date, enabled: true, lastFiredOn: null });
    setTitle("");
    toast.success(`Guardado para el ${formatDayKey(date, { weekday: "long", day: "numeric", month: "long" })}`);
  };
  return (
    <form
      className="mb-5 grid grid-cols-2 gap-2 sm:flex"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) add();
      }}
    >
      <Input value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} placeholder={`Añadir algo a ${monthLabel(month, { year: false })}`} aria-label="Qué quieres añadir" className="col-span-2 min-w-0 sm:flex-1" />
      {!only && (
        <Select value={what} onChange={(e) => setWhat(e.target.value as What)} aria-label="Tipo" className="sm:w-40">
          <option value="tasks">Tarea</option>
          <option value="goals">Objetivo</option>
          <option value="reminders">Recordatorio</option>
        </Select>
      )}
      <Input type="date" value={date} min={first} max={monthEnd(month)} onChange={(e) => setDate(e.target.value)} aria-label="Día" className="sm:w-40" />
      {what === "reminders" && <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Hora" className="sm:w-36" />}
      <Button type="submit" variant="primary" disabled={!ok} className={what === "reminders" ? "" : "col-span-2"}>
        <Plus /> Añadir
      </Button>
    </form>
  );
}
