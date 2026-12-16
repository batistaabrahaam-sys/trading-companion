"use client";

import { useAppStore } from "@/lib/store";
import { useCollection, useNow, ruleOfDay, tasksForDay, isDoneOn, useMediaQuery } from "@/lib/store/hooks";
import { dayKey, formatLongDate, hourInTz, weekdayOfKey } from "@/lib/time";
import { ProgressRing } from "@/components/ui/progress-ring";
import { TrendingUp } from "lucide-react";

function greeting(h: number) {
  if (h < 6) return "Buenas noches";
  if (h < 13) return "Buenos días";
  if (h < 20) return "Buenas tardes";
  return "Buenas noches";
}

export function useDailyScore(day: string | null) {
  const tasks = useCollection("tasks");
  const goals = useCollection("goals");
  const sessions = useCollection("sessions");
  const tz = useAppStore((s) => s.settings.timezone);
  if (!day) return { total: 0, done: 0 };
  const t = tasksForDay(tasks, day, tz);
  const g = goals.filter((x) => x.date === day);
  const wd = weekdayOfKey(day);
  const sess = sessions.filter((s) => s.enabled && s.days.includes(wd));
  const checklistTotal = sess.reduce((a, s) => a + s.checklist.length, 0);
  const checklistDone = sess.reduce((a, s) => a + (s.checklistDone[day] ?? []).filter((id) => s.checklist.some((c) => c.id === id)).length, 0);
  const total = t.length + g.length + checklistTotal;
  const done = t.filter((x) => isDoneOn(x, day)).length + g.filter((x) => x.done).length + checklistDone;
  return { total, done };
}

export function DashboardHero() {
  const name = useAppStore((s) => s.settings.displayName);
  const tz = useAppStore((s) => s.settings.timezone);
  const rules = useCollection("rules");
  const now = useNow(60_000);
  const today = now ? dayKey(now, tz) : null;
  const rule = today ? ruleOfDay(rules, today) : null;
  const { total, done } = useDailyScore(today);
  const pct = total ? done / total : 0;
  const compact = !useMediaQuery("(min-width: 640px)");

  return (
    <section className="relative mb-6 flex items-start justify-between gap-4 sm:items-center sm:gap-6">
      <div className="min-w-0">
        <h1 className="font-display text-[1.7rem] leading-tight font-semibold tracking-tight sm:text-[2.6rem] sm:leading-[1.1]">
          {now ? greeting(hourInTz(now, tz)) : "Hola"}
          {name ? (
            <>
              , <span className="text-accent text-glow">{name}.</span>
            </>
          ) : (
            "."
          )}
        </h1>
        <p className="mt-1.5 text-sm text-muted first-letter:uppercase sm:text-base">{now ? formatLongDate(now, tz) : " "}</p>
        {rule ? (
          <p className="mt-3 max-w-2xl text-sm text-fg/75">
            <span className="text-accent">Regla del día · </span>“{rule.text}”
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted">Configura tus reglas y sesiones para empezar tu rutina.</p>
        )}
      </div>
      <div className="relative shrink-0">
        <div className="absolute inset-4 rounded-full bg-accent/20 blur-2xl" />
        <ProgressRing value={pct} size={compact ? 92 : 136} stroke={compact ? 7 : 9}>
          <div className="text-center">
            <TrendingUp className="mx-auto size-3.5 text-accent max-sm:hidden" />
            <p className="font-display text-xl font-semibold tabular-nums text-glow text-accent sm:text-3xl">{total ? Math.round(pct * 100) : 0}%</p>
            <p className="text-[10px] text-muted sm:text-[11px]">{total ? `${done}/${total} hoy` : "Sin items"}</p>
          </div>
        </ProgressRing>
      </div>
    </section>
  );
}
