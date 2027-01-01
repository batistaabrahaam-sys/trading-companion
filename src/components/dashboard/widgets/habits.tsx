"use client";

import Link from "next/link";
import { Flame } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday, isRecurring, isSuspended, isWeekly, occursOn, weekApplies } from "@/lib/store/hooks";
import { weekKeys, weekdayOfKey, WEEKDAYS_SHORT } from "@/lib/time";
import { WidgetFrame } from "../widget-frame";
import { EmptyState } from "@/components/ui/panel";
import { WeeklyHabitRow } from "@/components/modules/habits/weekly-habit-row";
import { cn } from "@/lib/utils";

export function HabitsWidget() {
  const today = useToday();
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const tz = useAppStore((s) => s.settings.timezone);
  const toggle = useAppStore((s) => s.toggleTask);
  const days = today ? weekKeys(today, weekStartsOn) : [];
  const all = useCollection("tasks").filter((t) => isRecurring(t) && !isSuspended(t));
  // the ones of this month; in the week a month ends, also the ones it leaves behind
  const weekly = today ? all.filter((t) => isWeekly(t) && weekApplies(t, today, weekStartsOn, tz)) : [];
  const daily = all.filter((t) => !isWeekly(t) && days.some((d) => occursOn(t, d, weekStartsOn, tz)));
  const tasks = [...daily, ...weekly];

  return (
    <WidgetFrame title="Hábitos de la semana" icon={<Flame />} href="/app/review">
      {!tasks.length ? (
        <EmptyState
          compact
          title="Los hábitos son tareas recurrentes"
          description="Crea una tarea diaria o semanal para seguir tu constancia."
          action={
            <Link href="/app/tasks" className="text-xs font-medium text-accent hover:underline">
              Crear tarea recurrente
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
        {daily.length > 0 && <div className="scrollbar-thin -mx-1 overflow-x-auto px-1">
          <table className="w-full min-w-[300px] border-separate border-spacing-y-1">
            <thead>
              <tr>
                <th className="sr-only">Hábito</th>
                {days.map((d) => (
                  <th key={d} className={cn("w-7 pb-1 text-center text-[11px] font-medium", d === today ? "text-accent" : "text-muted")}>
                    {WEEKDAYS_SHORT[weekdayOfKey(d)]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {daily.slice(0, 6).map((t) => (
                <tr key={t.id}>
                  <td className="max-w-[7.5rem] truncate pr-2 text-[13px] text-fg/85">{t.title}</td>
                  {days.map((d) => {
                    const applies = occursOn(t, d, weekStartsOn, tz);
                    const done = t.completions.includes(d);
                    const future = !!today && d > today;
                    return (
                      <td key={d} className="text-center">
                        <button
                          type="button"
                          disabled={!applies || future}
                          onClick={() => toggle(t.id, d)}
                          aria-label={`${t.title} ${d}${done ? " completado" : ""}`}
                          aria-pressed={done}
                          className={cn(
                            "mx-auto grid size-5.5 place-items-center rounded-full border transition-all",
                            !applies && "border-transparent opacity-20",
                            applies && !done && "border-white/15 hover:border-accent/60",
                            done && "border-accent bg-accent/80 shadow-[0_0_12px_rgb(var(--accent)/0.75)]",
                            future && applies && "opacity-40",
                          )}
                        >
                          {done && <span className="size-2 rounded-full bg-white/80" />}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>}
        {today && weekly.length > 0 && (
          <div className={cn("space-y-3.5", daily.length > 0 && "border-t border-white/6 pt-3")}>
            <p className="text-[11px] font-medium text-muted">Una vez por semana</p>
            {weekly.map((t) => (
              <WeeklyHabitRow key={t.id} task={t} anchor={today} today={today} />
            ))}
          </div>
        )}
        </div>
      )}
    </WidgetFrame>
  );
}
