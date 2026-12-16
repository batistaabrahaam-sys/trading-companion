"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays, Zap, Plus, ArrowRight, ShieldCheck, Target, ListChecks, ClipboardCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useNow, ruleOfDay, tasksForDay, isDoneOn, useMediaQuery } from "@/lib/store/hooks";
import { dayKey, formatCountdown, hourInTz, weekdayOfKey } from "@/lib/time";
import { rankSessions } from "@/lib/widgets/snapshot";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Button } from "@/components/ui/button";
import { ACCENT_RGB } from "@/components/ui/badge";
import { ProfileMenu } from "@/components/shell/profile-menu";
import { cn } from "@/lib/utils";

function greeting(h: number) {
  if (h < 6) return "Buenas noches";
  if (h < 13) return "Buenos días";
  if (h < 20) return "Buenas tardes";
  return "Buenas noches";
}

/** Today's completion across tasks, goals and pre-session checklists (real data only). */
export function useDailyScore(day: string | null) {
  const tasks = useCollection("tasks");
  const goals = useCollection("goals");
  const sessions = useCollection("sessions");
  const tz = useAppStore((s) => s.settings.timezone);
  const empty = { total: 0, done: 0, tasks: [0, 0], goals: [0, 0], checklist: [0, 0] } as const;
  if (!day) return empty;
  const t = tasksForDay(tasks, day, tz);
  const g = goals.filter((x) => x.date === day);
  const wd = weekdayOfKey(day);
  const sess = sessions.filter((s) => s.enabled && s.days.includes(wd));
  const checklistTotal = sess.reduce((a, s) => a + s.checklist.length, 0);
  const checklistDone = sess.reduce((a, s) => a + (s.checklistDone[day] ?? []).filter((id) => s.checklist.some((c) => c.id === id)).length, 0);
  const tDone = t.filter((x) => isDoneOn(x, day)).length;
  const gDone = g.filter((x) => x.done).length;
  return {
    total: t.length + g.length + checklistTotal,
    done: tDone + gDone + checklistDone,
    tasks: [tDone, t.length],
    goals: [gDone, g.length],
    checklist: [checklistDone, checklistTotal],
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
      <div className="glass flex h-11 items-center gap-2.5 !rounded-2xl px-4 text-sm">
        <CalendarDays className="size-4 text-accent" />
        <span className="first-letter:uppercase">{date || " "}</span>
      </div>
      {top && top.st.kind !== "none" && (
        <Link href="/app/sessions" className="glass hidden h-11 items-center gap-2.5 !rounded-2xl px-4 text-sm hover:border-white/15 sm:flex">
          <span className="size-2 rounded-full pulse-dot" style={{ background: `rgb(${ACCENT_RGB[top.s.color]})` }} />
          <span className="font-medium">{top.s.name}</span>
          <span className="font-mono text-xs text-muted tabular-nums">
            {top.st.kind === "open" ? `abierta · ${formatCountdown(top.st.msLeft)}` : `en ${formatCountdown(top.st.msUntil)}`}
          </span>
        </Link>
      )}
      <ProfileMenu className="ml-auto hidden lg:block" />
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
  const name = useAppStore((s) => s.settings.displayName);
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(60_000);
  return (
    <section className="relative overflow-hidden py-2 sm:py-4">
      <Waves />
      <div className="relative">
        <h1 className="font-display text-[2rem] leading-tight font-semibold tracking-tight sm:text-5xl sm:leading-[1.08]">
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
        <p className="mt-2 max-w-2xl text-[15px] text-muted sm:text-lg">Tu centro de control de trading: organiza, enfócate y mejora cada día.</p>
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
    <section className="glass relative flex items-center gap-4 overflow-hidden p-5 sm:gap-5 sm:p-6" aria-label="Regla del día">
      <div aria-hidden className="pointer-events-none absolute -left-10 top-1/2 size-40 -translate-y-1/2 rounded-full bg-accent/20 blur-3xl" />
      <Zap className="relative size-8 shrink-0 fill-accent/25 text-accent drop-shadow-[0_0_12px_rgb(var(--accent)/0.7)] sm:size-9" />
      {rule ? (
        <div className="relative min-w-0 flex-1">
          <p className="mb-1 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">Regla del día</p>
          <blockquote className="font-display text-lg leading-snug font-medium text-balance sm:text-xl">“{rule.text}”</blockquote>
        </div>
      ) : (
        <form
          className="relative flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center"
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
            className="glass-inset h-10 min-w-0 flex-1 rounded-xl px-3 text-sm outline-none focus:border-accent/50"
          />
          <Button type="submit" size="sm" variant="primary" disabled={!text.trim()}>
            <Plus /> Guardar regla
          </Button>
        </form>
      )}
      {rule && (
        <Button asChild size="sm" variant="ghost" className="relative shrink-0 max-sm:hidden">
          <Link href="/app/rules">
            <ShieldCheck /> Reglas
          </Link>
        </Button>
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

export function SummaryPanel() {
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(60_000);
  const today = now ? dayKey(now, tz) : null;
  const score = useDailyScore(today);
  const pct = score.total ? score.done / score.total : 0;
  const compact = !useMediaQuery("(min-width: 1280px)");
  return (
    <section className="glass flex h-full flex-col p-5 sm:p-6" aria-label="Tu progreso de hoy">
      <header className="mb-4 flex items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-semibold">Tu progreso de hoy</h2>
        <Link href="/app/review" className="flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-[11px] text-muted hover:border-accent/40 hover:text-fg">
          Semana <ArrowRight className="size-3" />
        </Link>
      </header>
      <div className={cn("flex flex-1 gap-5", compact ? "items-center" : "flex-col items-center justify-center")}>
        <div className="relative shrink-0">
          <div className="absolute inset-4 rounded-full bg-accent/20 blur-2xl" />
          <ProgressRing value={pct} size={compact ? 104 : 168} stroke={compact ? 8 : 11}>
            <div className="text-center">
              <p className="font-display text-2xl font-semibold tabular-nums text-glow xl:text-4xl">{score.total ? Math.round(pct * 100) : 0}%</p>
              <p className="text-[10px] text-muted xl:text-[11px]">{score.total ? `${score.done}/${score.total} hoy` : "Sin items"}</p>
            </div>
          </ProgressRing>
        </div>
        <ul className="w-full min-w-0 space-y-2.5">
          <SummaryRow icon={ListChecks} label="Tareas" value={score.tasks} />
          <SummaryRow icon={Target} label="Objetivos" value={score.goals} />
          <SummaryRow icon={ClipboardCheck} label="Checklist pre-sesión" value={score.checklist} />
        </ul>
      </div>
      {!score.total && <p className="mt-4 text-center text-xs text-muted">Añade tareas u objetivos para ver tu progreso.</p>}
    </section>
  );
}
