"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, ChevronLeft, ChevronRight, Flame, Target, NotebookPen, CalendarCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useToday, isRecurring, isSuspended, isWeekly, occursOn, isDoneOn, weekApplies, weekCompletion, useShowTrading } from "@/lib/store/hooks";
import { addDaysKey, dayKey, formatDayKey, weekKeys, weekdayOfKey, WEEKDAYS_SHORT } from "@/lib/time";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState, GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { WeeklyHabitRow } from "@/components/modules/habits/weekly-habit-row";
import { cn } from "@/lib/utils";
import type { Task } from "@/types/domain";

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <GlassPanel className="!p-4">
      <div className="flex items-center gap-2 text-xs text-muted [&_svg]:size-4 [&_svg]:text-accent">
        {icon}
        {label}
      </div>
      <p className="mt-2 font-display text-3xl font-semibold tabular-nums">{value}</p>
      <p className="mt-0.5 text-[11px] text-muted">{hint}</p>
    </GlassPanel>
  );
}

export function ReviewView() {
  const hydrated = useHydrated();
  const today = useToday();
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const tasks = useCollection("tasks");
  const trading = useShowTrading();
  const recaps = useCollection("recaps");
  const goals = useCollection("goals");
  const sessions = useCollection("sessions");
  const [offset, setOffset] = useState(0);

  const data = useMemo(() => {
    if (!today) return null;
    const days = weekKeys(addDaysKey(today, offset * 7), weekStartsOn);
    const scheduledOn = (t: Task, d: string) =>
      isRecurring(t) ? occursOn(t, d, weekStartsOn, tz) : t.dueDate === d || (!!t.completedAt && dayKey(new Date(t.completedAt), tz) === d);
    const doneOn = (t: Task, d: string) => (isRecurring(t) ? (isWeekly(t) ? weekCompletion(t, d, weekStartsOn) === d : t.completions.includes(d)) : !!t.completedAt && dayKey(new Date(t.completedAt), tz) === d);

    const perDay = days.map((d) => {
      // a suspended task is not owed, but what was done before suspending it still counts
      const sched = tasks.filter((t) => scheduledOn(t, d) && (!isSuspended(t) || doneOn(t, d)));
      const done = tasks.filter((t) => doneOn(t, d)).length;
      const g = goals.filter((x) => x.date === d);
      const checklist = sessions.reduce((a, s) => a + (s.checklistDone[d] ?? []).length, 0);
      const recap = recaps.find((r) => r.date === d);
      return {
        d,
        label: WEEKDAYS_SHORT[weekdayOfKey(d)],
        scheduled: sched.length,
        done,
        goalsDone: g.filter((x) => x.done).length,
        goals: g.length,
        active: done > 0 || g.some((x) => x.done) || checklist > 0 || !!recap,
        recap,
        future: d > today,
      };
    });
    const elapsed = perDay.filter((x) => !x.future);
    const sched = elapsed.reduce((a, x) => a + x.scheduled, 0);
    const done = elapsed.reduce((a, x) => a + Math.min(x.done, Math.max(x.scheduled, x.done)), 0);
    const habits = tasks.filter((t) => isRecurring(t) && !isWeekly(t) && !isSuspended(t) && days.some((d) => occursOn(t, d, weekStartsOn, tz))).map((t) => {
      const applicable = elapsed.filter((x) => occursOn(t, x.d, weekStartsOn, tz));
      const hits = applicable.filter((x) => t.completions.includes(x.d)).length;
      return { t, applicable: applicable.length, hits, days };
    });
    const weekly = tasks.filter((t) => isRecurring(t) && isWeekly(t) && !isSuspended(t) && weekApplies(t, days[0], weekStartsOn, tz));
    const weeklyDone = weekly.filter((t) => weekCompletion(t, days[0], weekStartsOn)).length;
    const weekRecaps = perDay.filter((x) => x.recap).map((x) => x.recap!);
    const moods = weekRecaps.map((r) => r.mood).filter((m): m is NonNullable<typeof m> => m != null);
    return {
      days,
      perDay,
      completion: sched ? Math.min(1, done / sched) : null,
      consistency: elapsed.length ? elapsed.filter((x) => x.active).length / elapsed.length : 0,
      activeDays: elapsed.filter((x) => x.active).length,
      elapsed: elapsed.length,
      done,
      sched,
      habits,
      weekly,
      weeklyDone,
      weekRecaps,
      avgMood: moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null,
    };
  }, [today, offset, weekStartsOn, tasks, goals, sessions, recaps, tz]);

  if (!hydrated || !today || !data) return <PageSkeleton />;

  const range = `${formatDayKey(data.days[0], { day: "numeric", month: "short" })} – ${formatDayKey(data.days[6], { day: "numeric", month: "short" })}`;
  const hasAny = data.perDay.some((x) => x.scheduled || x.active);

  return (
    <div>
      <PageHeader
        eyebrow="Weekly Review"
        title="Revisión semanal"
        description="Constancia, cumplimiento y evolución de hábitos con tus propios datos."
        actions={
          <div className="glass flex items-center gap-1 !rounded-xl p-1">
            <Button size="icon-sm" variant="ghost" aria-label="Semana anterior" onClick={() => setOffset((o) => o - 1)}>
              <ChevronLeft />
            </Button>
            <span className="min-w-36 text-center text-xs font-medium">{offset === 0 ? `Esta semana · ${range}` : range}</span>
            <Button size="icon-sm" variant="ghost" aria-label="Semana siguiente" disabled={offset >= 0} onClick={() => setOffset((o) => o + 1)}>
              <ChevronRight />
            </Button>
          </div>
        }
      />

      <div className={cn("mb-4 grid grid-cols-2 gap-3", trading ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
        <Stat icon={<CalendarCheck />} label="Constancia" value={`${Math.round(data.consistency * 100)}%`} hint={`${data.activeDays} de ${data.elapsed} días con actividad`} />
        <Stat icon={<Target />} label="Cumplimiento" value={data.completion == null ? "—" : `${Math.round(data.completion * 100)}%`} hint={data.sched ? `${data.done} de ${data.sched} tareas programadas` : "Sin tareas programadas"} />
        <Stat icon={<Flame />} label="Hábitos activos" value={String(data.habits.length + data.weekly.length)} hint={data.weekly.length ? `${data.weeklyDone} de ${data.weekly.length} semanales hechos` : "Tareas recurrentes"} />
        {trading && <Stat icon={<NotebookPen />} label="Recaps" value={String(data.weekRecaps.length)} hint={data.avgMood ? `Ánimo medio ${data.avgMood.toFixed(1)}/5` : "Sin ánimo registrado"} />}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <GlassPanel>
          <PanelHeader title="Tareas completadas por día" icon={<BarChart3 />} />
          {!hasAny ? (
            <EmptyState compact icon={<BarChart3 />} title="Sin actividad esta semana" description="Completa tareas para ver tu evolución." />
          ) : (
            <>
              <div className="h-56" role="img" aria-label="Gráfico de tareas completadas por día">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.perDay} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="rgb(var(--line) / 0.06)" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "rgb(var(--muted))", fontSize: 11 }} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: "rgb(var(--muted))", fontSize: 11 }} />
                    <Tooltip
                      cursor={{ fill: "rgb(var(--line) / 0.04)" }}
                      contentStyle={{ background: "rgb(var(--bg-2) / 0.96)", border: "1px solid rgb(var(--line) / 0.1)", borderRadius: 12, fontSize: 12, color: "rgb(var(--fg))" }}
                      labelStyle={{ color: "rgb(var(--muted))" }}
                      formatter={(v) => [`${v}`, "Completadas"]}
                      labelFormatter={(_, p) => (p?.[0] ? formatDayKey((p[0].payload as { d: string }).d, { weekday: "long", day: "numeric" }) : "")}
                    />
                    <Bar dataKey="done" fill="rgb(var(--accent))" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <table className="mt-3 w-full text-xs">
                <caption className="sr-only">Detalle por día</caption>
                <thead>
                  <tr className="text-muted">
                    <th className="py-1 text-left font-medium">Día</th>
                    <th className="py-1 text-right font-medium">Completadas</th>
                    <th className="py-1 text-right font-medium">Programadas</th>
                    <th className="py-1 text-right font-medium">Objetivos</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {data.perDay.map((x) => (
                    <tr key={x.d} className={cn("border-t border-white/5", x.future && "text-muted/50", x.d === today && "text-accent")}>
                      <td className="py-1 font-sans capitalize">{formatDayKey(x.d, { weekday: "short", day: "numeric" })}</td>
                      <td className="py-1 text-right">{x.done}</td>
                      <td className="py-1 text-right">{x.scheduled}</td>
                      <td className="py-1 text-right">{x.goals ? `${x.goalsDone}/${x.goals}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Evolución de hábitos" icon={<Flame />} />
          {!data.habits.length && !data.weekly.length ? (
            <EmptyState compact title="Sin tareas recurrentes" description="Crea tareas diarias o semanales en Task Manager." />
          ) : (
            <>
            {data.weekly.length > 0 && (
              <div className={cn("space-y-4", data.habits.length > 0 && "mb-4 border-b border-white/6 pb-4")}>
                <p className="text-[11px] font-medium text-muted">Una vez por semana · últimas 8 semanas</p>
                {data.weekly.map((t) => (
                  <WeeklyHabitRow key={t.id} task={t} anchor={data.days[0]} today={today} weeks={8} />
                ))}
              </div>
            )}
            <ul className="space-y-3">
              {data.habits.map(({ t, applicable, hits }) => (
                <li key={t.id}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="truncate">{t.title}</span>
                    <span className="font-mono text-xs text-muted">
                      {hits}/{applicable}
                    </span>
                  </div>
                  <div className="flex gap-1">
                    {data.days.map((d) => {
                      const applies = occursOn(t, d, weekStartsOn, tz);
                      const done = isDoneOn(t, d, weekStartsOn);
                      return (
                        <span
                          key={d}
                          title={formatDayKey(d)}
                          className={cn("h-2 flex-1 rounded-full", !applies ? "bg-white/[0.03]" : done ? "bg-accent shadow-[0_0_8px_rgb(var(--accent)/0.6)]" : d > today ? "bg-white/[0.06]" : "bg-white/12")}
                        />
                      );
                    })}
                  </div>
                </li>
              ))}
            </ul>
            </>
          )}
        </GlassPanel>
      </div>

      {trading && (
      <GlassPanel className="mt-4">
        <PanelHeader title="Resumen semanal" icon={<NotebookPen />} subtitle="De tus recaps" />
        {!data.weekRecaps.length ? (
          <EmptyState compact title="No hay recaps esta semana" description="Escribe tu cierre diario en Session Recap." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-emerald uppercase">Lo que salió bien</p>
              <ul className="space-y-1.5 text-sm">
                {data.weekRecaps.filter((r) => r.wins).map((r) => (
                  <li key={r.id} className="border-l-2 border-emerald/40 pl-3">
                    <span className="text-[11px] text-muted capitalize">{formatDayKey(r.date, { weekday: "short" })} · </span>
                    {r.wins}
                  </li>
                ))}
                {!data.weekRecaps.some((r) => r.wins) && <li className="text-xs text-muted">—</li>}
              </ul>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold tracking-wide text-orange uppercase">Lecciones</p>
              <ul className="space-y-1.5 text-sm">
                {data.weekRecaps.filter((r) => r.lessons).map((r) => (
                  <li key={r.id} className="border-l-2 border-orange/40 pl-3">
                    <span className="text-[11px] text-muted capitalize">{formatDayKey(r.date, { weekday: "short" })} · </span>
                    {r.lessons}
                  </li>
                ))}
                {!data.weekRecaps.some((r) => r.lessons) && <li className="text-xs text-muted">—</li>}
              </ul>
            </div>
          </div>
        )}
      </GlassPanel>
      )}
    </div>
  );
}
