"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Zap, Plus, ArrowRight, ShieldCheck, Target, ListChecks, Trophy } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useNow, ruleOfDay, tasksForDay, isDoneOn, useShowTrading } from "@/lib/store/hooks";
import { dayKey, formatCountdown, hourInTz } from "@/lib/time";
import { useMonthlyProgress } from "@/lib/progress/use-monthly";
import { PIN_META, monthLabel, nextTaskPin } from "@/lib/progress/pins";
import { PinnedChip } from "./pinned-chip";
import { PinBadge } from "@/components/ui/pin-badge";
import { rankSessions } from "@/lib/widgets/snapshot";
import { ProgressRing } from "@/components/ui/progress-ring";
import { AnimatedCounter } from "@/components/ui/animated-counter";

const pctText = (v: number) => `${Math.round(v)}%`;
import { Button } from "@/components/ui/button";
import { ACCENT_RGB } from "@/components/ui/badge";
import { IgluButton } from "@/components/iglu/iglu";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { cn } from "@/lib/utils";

function greeting(h: number) {
  if (h < 6) return "Buenas noches";
  if (h < 13) return "Buenos días";
  if (h < 20) return "Buenas tardes";
  return "Buenas noches";
}

/** Today's completion across tasks and goals (real data only). */
export function useDailyScore(day: string | null) {
  const tasks = useCollection("tasks");
  const goals = useCollection("goals");
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const empty = { total: 0, done: 0, tasks: [0, 0], goals: [0, 0] } as const;
  if (!day) return empty;
  const t = tasksForDay(tasks, day, tz, weekStartsOn);
  const g = goals.filter((x) => x.date === day);
  const tDone = t.filter((x) => isDoneOn(x, day, weekStartsOn)).length;
  const gDone = g.filter((x) => x.done).length;
  return {
    total: t.length + g.length,
    done: tDone + gDone,
    tasks: [tDone, t.length],
    goals: [gDone, g.length],
  } as const;
}

/* --------------------------------- top bar -------------------------------- */

export function DashboardTopbar() {
  const tz = useAppStore((s) => s.settings.timezone);
  const sessions = useCollection("sessions");
  const now = useNow(1000);
  const top = now ? rankSessions(sessions, now)[0] : undefined;
  const date = now
    ? new Intl.DateTimeFormat("es", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: tz }).format(now)
    : "";
  return (
    <div className="mb-6 flex items-center gap-3">
      <div className="glass flex h-11 shrink-0 items-center gap-2.5 !rounded-2xl px-4 text-sm">
        <CalendarDays className="size-4 text-accent" />
        <span className="first-letter:uppercase">{date || " "}</span>
      </div>
      {top && top.st.kind !== "none" && (
        <Link href="/app/sessions" className="glass hidden h-11 shrink-0 items-center gap-2.5 !rounded-2xl px-4 text-sm hover:border-white/15 sm:flex">
          <span className="size-2 rounded-full pulse-dot" style={{ background: `rgb(${ACCENT_RGB[top.s.color]})` }} />
          <span className="font-medium">{top.s.name}</span>
          <span className="font-mono text-xs text-muted tabular-nums">
            {top.st.kind === "open" ? `abierta · ${formatCountdown(top.st.msLeft)}` : `en ${formatCountdown(top.st.msUntil)}`}
          </span>
        </Link>
      )}
      <PinnedChip />
      <div className="ml-auto hidden items-center gap-2.5 lg:flex">
        <IgluButton />
        <ProfileMenu />
      </div>
    </div>
  );
}

/* ---------------------------------- hero ---------------------------------- */

/** Decorative light waves (pure ornament: no data). */
function Waves() {
  return (
    <svg aria-hidden viewBox="0 0 600 220" preserveAspectRatio="none" className="pointer-events-none absolute inset-y-0 right-0 h-full w-[70%] opacity-70 [mask-image:linear-gradient(90deg,transparent,black_40%)]">
      <defs>
        <linearGradient id="tc-wave" x1="0" x2="1">
          <stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0" />
          <stop offset="0.6" stopColor="rgb(var(--accent))" stopOpacity="0.55" />
          <stop offset="1" stopColor="rgb(var(--accent-2))" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      {[0, 1, 2, 3].map((i) => (
        <path
          key={i}
          d={`M0 ${150 - i * 14} C 140 ${70 - i * 10}, 260 ${200 - i * 6}, 400 ${110 - i * 12} S 560 ${40 + i * 8}, 600 ${60 + i * 10}`}
          fill="none"
          stroke="url(#tc-wave)"
          strokeWidth={i === 1 ? 1.6 : 0.8}
          opacity={1 - i * 0.2}
        />
      ))}
    </svg>
  );
}

export function DashboardHero() {
  const trading = useShowTrading();
  const name = useAppStore((s) => s.settings.displayName);
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(60_000);
  return (
    <section className="relative overflow-hidden py-2 sm:py-4">
      <Waves />
      <div className="relative">
        <h1 className="font-display text-[2rem] leading-tight font-semibold tracking-tight sm:text-5xl sm:leading-[1.08] xl:text-[2.75rem]">
          {name ? (
            <>
              Hola, <span className="text-glow">{name}</span>
            </>
          ) : now ? (
            greeting(hourInTz(now, tz))
          ) : (
            "Hola"
          )}
        </h1>
        <p className="mt-2 max-w-2xl text-[15px] text-muted sm:text-lg xl:text-base">{trading ? "Tu centro de control de trading: organiza, enfócate y mejora cada día." : "Tu centro de control: organiza, enfócate y mejora cada día."}</p>
      </div>
    </section>
  );
}

/* ------------------------------ rule of the day --------------------------- */

export function RulePanel() {
  const rules = useCollection("rules");
  const tz = useAppStore((s) => s.settings.timezone);
  const create = useAppStore((s) => s.create);
  const now = useNow(60_000);
  const rule = now ? ruleOfDay(rules, dayKey(now, tz)) : null;
  const [text, setText] = useState("");
  return (
    <section className="glass relative flex h-full flex-col gap-3 overflow-hidden p-5" aria-label="Regla del día">
      <div aria-hidden className="pointer-events-none absolute -top-12 -right-10 size-40 rounded-full bg-accent/20 blur-3xl" />
      <header className="relative flex items-center gap-2.5">
        <Zap className="size-6 shrink-0 fill-accent/25 text-accent drop-shadow-[0_0_12px_rgb(var(--accent)/0.7)]" />
        <p className="flex-1 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">Regla del día</p>
        {rule && (
          <Link href="/app/rules" className="flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-muted hover:border-accent/40 hover:text-fg">
            <ShieldCheck className="size-3" /> Reglas
          </Link>
        )}
      </header>
      {rule ? (
        <blockquote className="relative flex flex-1 items-center font-display text-lg leading-snug font-medium text-balance">“{rule.text}”</blockquote>
      ) : (
        <form
          className="relative flex min-w-0 flex-1 flex-col justify-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            create("rules", { text: text.trim(), category: "General", favorite: true });
            setText("");
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Escribe la regla que más necesitas recordar"
            aria-label="Nueva regla"
            className="glass-inset h-10 min-w-0 rounded-xl px-3 text-sm outline-none focus:border-accent/50"
          />
          <Button type="submit" size="sm" variant="primary" disabled={!text.trim()}>
            <Plus /> Guardar regla
          </Button>
        </form>
      )}
    </section>
  );
}

/* -------------------------------- summary --------------------------------- */

function SummaryRow({ icon: Icon, label, value }: { icon: typeof Target; label: string; value: readonly [number, number] }) {
  const [d, t] = value;
  const complete = t > 0 && d === t;
  return (
    <li className="flex items-center gap-3 text-sm">
      <span className={cn("grid size-7 place-items-center rounded-full border [&_svg]:size-3.5", complete ? "border-emerald/40 bg-emerald/15 text-emerald" : "border-white/10 text-muted")}>
        <Icon />
      </span>
      <span className="min-w-0 flex-1 truncate text-fg/85">{label}</span>
      <span className="font-mono text-xs text-muted tabular-nums">{t ? `${d}/${t}` : "—"}</span>
    </li>
  );
}

/** Top-center card: this month's overall progress (Mi progreso), plus today's counts. */
export function MonthPanel() {
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(60_000);
  const today = now ? dayKey(now, tz) : null;
  const score = useDailyScore(today);
  const history = useMonthlyProgress();
  const month = history?.[0];
  const pin = month?.pin ?? null;
  const next = month ? nextTaskPin(month.tasksDone) : null;
  const value = month?.score ?? 0;
  return (
    <section className="glass flex h-full flex-col p-5" aria-label="Progreso del mes">
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-semibold first-letter:uppercase">Progreso de {month ? monthLabel(month.month, { year: false }) : "este mes"}</h2>
        <Link href="/app/progress" className="flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-muted hover:border-accent/40 hover:text-fg">
          Mi progreso <ArrowRight className="size-3" />
        </Link>
      </header>
      <div className="flex flex-1 items-center gap-5">
        <div className="relative shrink-0">
          <div className="absolute inset-4 rounded-full bg-accent/20 blur-2xl" />
          <ProgressRing value={value} size={128} stroke={10}>
            <div className="text-center">
              <p className="font-display text-3xl font-semibold tabular-nums text-glow" data-testid="dashboard-month-score">
                {month?.score == null ? "—" : <AnimatedCounter value={Math.round(value * 100)} format={pctText} />}
              </p>
              <p className="text-[10px] text-muted">del mes</p>
            </div>
          </ProgressRing>
        </div>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex items-center gap-2.5">
            <PinBadge tier={pin ?? "bronze"} locked={!pin} icon={Trophy} size={40} />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{pin ? `Pin ${PIN_META[pin].name}` : "Sin pin aún"}</p>
              <p className="truncate text-[11px] text-muted">
                {!month ? "Completa tareas para ganar tu pin" : next ? `${PIN_META[next.id].name} con ${next.min} tareas · ${month.tasksDone} hechas` : "Nivel máximo"}
              </p>
            </div>
          </div>
          <ul className="space-y-2 border-t border-white/6 pt-3">
            <SummaryRow icon={ListChecks} label="Tareas hoy" value={score.tasks} />
            <SummaryRow icon={Target} label="Objetivos hoy" value={score.goals} />
          </ul>
        </div>
      </div>
    </section>
  );
}
