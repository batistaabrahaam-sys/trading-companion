"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { Pause, Play, RotateCcw, X, ShieldCheck, Minus, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useNow, useToday, tasksForDay, sortTasks, isDoneOn } from "@/lib/store/hooks";
import { dayKey, formatCountdown, sessionState } from "@/lib/time";
import { ProgressRing } from "@/components/ui/progress-ring";
import { CheckButton } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notifications/engine";
import { cn } from "@/lib/utils";

const KEY = "tc-focus-timer";
type TimerState = { endAt: number | null; remaining: number; total: number };

export function FocusView() {
  const hydrated = useHydrated();
  const minutes = useAppStore((s) => s.settings.focusMinutes);
  const setSettings = useAppStore((s) => s.setSettings);
  const tz = useAppStore((s) => s.settings.timezone);
  const tasks = useCollection("tasks");
  const rules = useCollection("rules");
  const sessions = useCollection("sessions");
  const toggleTask = useAppStore((s) => s.toggleTask);
  const toggleItem = useAppStore((s) => s.toggleSessionItem);
  const today = useToday();
  const now = useNow(250);
  const [stored, setT] = useState<TimerState>(() => {
    const raw = typeof window !== "undefined" ? sessionStorage.getItem(KEY) : null;
    return raw ? (JSON.parse(raw) as TimerState) : { endAt: null, remaining: 0, total: 0 };
  });
  const firedRef = useRef(false);
  // an idle, untouched timer always follows the configured duration
  const idle = !stored.endAt && stored.remaining === stored.total;
  const t: TimerState = idle ? { endAt: null, remaining: minutes * 60_000, total: minutes * 60_000 } : stored;

  useEffect(() => {
    sessionStorage.setItem(KEY, JSON.stringify(stored));
  }, [stored]);

  const left = t.endAt && now ? Math.max(0, t.endAt - now.getTime()) : t.remaining;
  useEffect(() => {
    if (t.endAt && left === 0 && !firedRef.current) {
      firedRef.current = true;
      setT((p) => ({ ...p, endAt: null, remaining: 0 }));
      void notify("Bloque de foco completado", "Tómate un descanso breve.");
    }
  }, [left, t.endAt]);

  if (!hydrated || !today) return <div className="fixed inset-0 z-[60] bg-bg" />;

  const running = !!t.endAt;
  const start = () => {
    firedRef.current = false;
    const rem = t.remaining > 0 ? t.remaining : t.total;
    setT({ ...t, remaining: rem, endAt: Date.now() + rem });
  };
  const pause = () => setT({ ...t, endAt: null, remaining: left });
  const reset = () => setT({ endAt: null, remaining: minutes * 60_000, total: minutes * 60_000 });

  const todayTasks = sortTasks(tasksForDay(tasks, today, tz), today).slice(0, 7);
  const favRules = rules.filter((r) => r.favorite).slice(0, 4);
  const next = now
    ? sessions
        .filter((s) => s.enabled && s.checklist.length)
        .map((s) => ({ s, st: sessionState(s, now) }))
        .filter((x) => x.st.kind !== "none")
        .sort((a, b) => (a.st.kind === "open" ? -1 : a.st.kind === "upcoming" ? a.st.msUntil : 1e15) - (b.st.kind === "open" ? -1 : b.st.kind === "upcoming" ? b.st.msUntil : 1e15))[0]
    : undefined;
  const nDay = next && now ? dayKey(now, next.s.timezone) : "";

  return createPortal(
    <div className="app-backdrop fixed inset-0 z-[60] overflow-y-auto">
      <div className="noise pointer-events-none fixed inset-0 opacity-60" />
      <div className="relative mx-auto flex min-h-full max-w-5xl flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10">
        <header className="flex items-center justify-between">
          <p className="text-[11px] font-semibold tracking-[0.2em] text-accent uppercase">Focus Mode</p>
          <Button asChild variant="glass" size="sm">
            <Link href="/app">
              <X /> Salir
            </Link>
          </Button>
        </header>

        <section className="flex flex-col items-center py-8 sm:py-12">
          <div className="relative">
            <div className={cn("absolute inset-8 rounded-full bg-accent/25 blur-3xl transition-opacity", running ? "opacity-100" : "opacity-40")} />
            <ProgressRing value={1 - left / t.total} size={260} stroke={10}>
              <div className="text-center">
                <p className="font-mono text-5xl font-semibold tabular-nums text-glow">{formatCountdown(left).replace(/^00:/, "")}</p>
                <p className="mt-1 text-xs text-muted">{running ? "En foco" : left === 0 ? "Completado" : "Listo"}</p>
              </div>
            </ProgressRing>
          </div>
          <div className="mt-8 flex items-center gap-3">
            <Button variant="ghost" size="icon" aria-label="Reiniciar" onClick={reset}>
              <RotateCcw />
            </Button>
            <Button variant="primary" size="lg" className="w-36" onClick={running ? pause : start}>
              {running ? <Pause /> : <Play />} {running ? "Pausar" : "Empezar"}
            </Button>
            <div className="glass-inset flex items-center gap-1 rounded-xl px-1">
              <Button variant="ghost" size="icon-sm" aria-label="Menos minutos" disabled={running || minutes <= 5} onClick={() => setSettings({ focusMinutes: minutes - 5 })}>
                <Minus />
              </Button>
              <span className="w-12 text-center font-mono text-xs">{minutes}m</span>
              <Button variant="ghost" size="icon-sm" aria-label="Más minutos" disabled={running || minutes >= 120} onClick={() => setSettings({ focusMinutes: minutes + 5 })}>
                <Plus />
              </Button>
            </div>
          </div>
        </section>

        <div className="grid gap-4 md:grid-cols-2">
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="glass p-5">
            <h2 className="mb-3 font-display font-semibold">{next ? `Checklist · ${next.s.name}` : "Tareas de hoy"}</h2>
            <ul className="space-y-2">
              {next
                ? next.s.checklist.map((c) => {
                    const on = (next.s.checklistDone[nDay] ?? []).includes(c.id);
                    return (
                      <li key={c.id} className="flex items-center gap-3">
                        <CheckButton checked={on} onChange={() => toggleItem(next.s.id, c.id, nDay)} label={c.text} />
                        <span className={cn("text-sm", on && "text-muted line-through")}>{c.text}</span>
                      </li>
                    );
                  })
                : null}
              {next && todayTasks.length > 0 && <li className="hairline my-3" />}
              {todayTasks.map((task) => {
                const on = isDoneOn(task, today);
                return (
                  <li key={task.id} className="flex items-center gap-3">
                    <CheckButton checked={on} onChange={() => toggleTask(task.id, today)} label={task.title} />
                    <span className={cn("text-sm", on && "text-muted line-through")}>{task.title}</span>
                  </li>
                );
              })}
              {!next && !todayTasks.length && <li className="text-sm text-muted">Nada pendiente. Respira y observa.</li>}
            </ul>
          </motion.section>
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} className="glass p-5">
            <h2 className="mb-3 flex items-center gap-2 font-display font-semibold">
              <ShieldCheck className="size-4 text-accent" /> Reglas importantes
            </h2>
            {favRules.length ? (
              <ul className="space-y-3">
                {favRules.map((r) => (
                  <li key={r.id} className="border-l-2 border-accent/50 pl-3 text-[15px] leading-snug">
                    {r.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                Marca reglas como favoritas en{" "}
                <Link className="text-accent hover:underline" href="/app/rules">
                  Rule Keeper
                </Link>{" "}
                para verlas aquí.
              </p>
            )}
          </motion.section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
