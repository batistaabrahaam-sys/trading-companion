"use client";

import { Check } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { countOn, isCounter, preferredDay, targetOf, weekApplies, weekCompletion, weekStreak } from "@/lib/store/hooks";
import { addDaysKey, formatDayKey, weekdayOfKey, weekKeys, WEEKDAYS_LONG } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ISODate, Task } from "@/types/domain";

/**
 * A habit done once per week: one check per week, never per day. Shows the last `weeks` weeks
 * ending in the week of `anchor`; every week that already started can be checked or unchecked.
 */
export function WeeklyHabitRow({ task: t, anchor, today, weeks = 6 }: { task: Task; anchor: ISODate; today: ISODate; weeks?: number }) {
  const ws = useAppStore((s) => s.settings.weekStartsOn);
  const tz = useAppStore((s) => s.settings.timezone);
  const toggle = useAppStore((s) => s.toggleTask);
  const pref = preferredDay(t);
  const list = Array.from({ length: weeks }, (_, i) => weekKeys(addDaysKey(anchor, (i - weeks + 1) * 7), ws));
  const applicable = list.filter((w) => weekApplies(t, w[0], ws, tz));
  const hits = applicable.filter((w) => weekCompletion(t, w[0], ws)).length;
  const selected = list[list.length - 1];
  const doneOn = weekCompletion(t, selected[0], ws);
  const streak = weekStreak(t, today, ws);
  const isCurrent = today >= selected[0] && today <= selected[6];
  const status = doneOn
    ? `Hecho el ${formatDayKey(doneOn, { weekday: "long", day: "numeric" })}`
    : !weekApplies(t, selected[0], ws, tz)
      ? "Aún no existía"
      : isCurrent
        ? `Pendiente esta semana${pref == null ? "" : ` · ${WEEKDAYS_LONG[pref].toLowerCase()}`}`
        : "Sin marcar esa semana";

  // which day a check is recorded on: today, or the preferred (else last) day of a past week
  const dayFor = (w: ISODate[]) => (today >= w[0] && today <= w[6] ? today : (w.find((d) => weekdayOfKey(d) === pref) ?? w[6]));

  return (
    <div data-testid="weekly-habit">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-[13px] text-fg/90">{t.title}</p>
        <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
          {hits}/{applicable.length} sem.
        </span>
      </div>
      <p className={cn("mb-1.5 text-[11px]", doneOn ? "text-emerald" : "text-muted")}>
        {status}
        {isCounter(t) && !doneOn && ` · ${countOn(t, selected[0], ws)}/${targetOf(t)}`}
        {streak > 1 && ` · ${streak} semanas seguidas`}
      </p>
      <div className="grid gap-1 sm:gap-1.5" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {list.map((w) => {
          const done = !!weekCompletion(t, w[0], ws);
          const applies = weekApplies(t, w[0], ws, tz);
          const now = today >= w[0] && today <= w[6];
          const range = `${formatDayKey(w[0], { day: "numeric", month: "short" })} – ${formatDayKey(w[6], { day: "numeric", month: "short" })}`;
          return (
            <button
              key={w[0]}
              type="button"
              disabled={!applies || w[0] > today}
              aria-pressed={done}
              aria-label={`${t.title}, ${now ? "esta semana" : "semana"} ${range}${done ? ", hecho" : ""}`}
              title={range}
              onClick={() => toggle(t.id, dayFor(w))}
              className={cn(
                "flex h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border text-[10px] leading-none tabular-nums transition-colors",
                done ? "border-accent/60 bg-accent/20 text-fg" : "border-white/10 bg-white/[0.03] text-muted hover:border-accent/50",
                now && !done && "border-accent/50 text-accent",
                !applies && "opacity-25",
              )}
            >
              {done ? <Check className="size-4 text-accent" strokeWidth={3} /> : <span className="size-3.5 rounded-full border border-current opacity-60" />}
              <span className="whitespace-nowrap tracking-tight">{now ? "Ahora" : `${Number(w[0].slice(8))}/${Number(w[0].slice(5, 7))}`}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
