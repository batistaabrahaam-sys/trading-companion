"use client";

import { MUSCLE_LABEL, catalogFind } from "@/lib/gym/catalog";
import { cleanEntries, deleteWorkout, newEntryId, saveWorkout } from "@/lib/gym/actions";
import { liters } from "@/lib/gym/water";
import { allow } from "@/lib/iglu/membership";
import { alive, useAppStore } from "@/lib/store";
import { isDoneOn, isSuspended } from "@/lib/store/hooks";
import { addDaysKey, dayKey, formatDayKey } from "@/lib/time";
import { isTradingPath } from "@/lib/trading-mode";
import type { GymExerciseEntry, ISODate, Task } from "@/types/domain";
import { VOICE_PAGES, type VoiceAction } from "./actions";

export interface Outcome {
  ok: boolean;
  text: string;
  detail?: string;
  /** page where it can be seen */
  href?: string;
  undo?: () => void;
}

const LB = 0.45359237;
const RESULT = { tp: "Take profit", sl: "Stop loss", be: "Break even" } as const;
const store = () => useAppStore.getState();
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .trim();
const words = (s: string) =>
  new Set(
    plain(s)
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .map((w) => w.replace(/s$/, "")),
  );

/** The pending task that shares most words with what was said: at least half of the shorter of the two. */
export function findTask(said: string, tasks: Task[]): Task | null {
  const a = words(said);
  let best: Task | null = null;
  let top = 0.5;
  for (const t of tasks) {
    const b = words(t.title);
    const same = [...a].filter((w) => b.has(w)).length;
    const n = plain(t.title) === plain(said) ? 2 : same ? same / Math.min(a.size, b.size) + same / 100 : 0;
    if (n > top) {
      best = t;
      top = n;
    }
  }
  return best;
}

const when = (d: ISODate, today: ISODate) =>
  d === today ? "hoy" : d === addDaysKey(today, 1) ? "mañana" : d === addDaysKey(today, -1) ? "ayer" : formatDayKey(d, { weekday: "long", day: "numeric", month: "long" });

function addTask(a: Extract<VoiceAction, { type: "task" }>, today: ISODate): Outcome {
  if (!allow("tasks")) return { ok: false, text: "Llegaste al límite de tareas de este mes" };
  const title = cap(a.title);
  const date = a.repeat === "none" ? (a.date ?? (a.time ? today : null)) : null;
  const t = store().create("tasks", {
    title,
    priority: a.priority,
    category: "General",
    scope: "daily",
    dueDate: date,
    recurrence: { type: a.repeat },
    target: 1,
    notes: "",
    completedAt: null,
    completions: [],
    status: "active",
    progress: {},
  });
  // tasks have no time of their own: the hour becomes a reminder
  const r = a.time ? store().create("reminders", { title, time: a.time, repeat: a.repeat === "none" ? "once" : a.repeat, date, enabled: true, lastFiredOn: null }) : null;
  const day = a.repeat === "daily" ? "cada día" : a.repeat === "weekdays" ? "de lunes a viernes" : date ? when(date, today) : "sin fecha";
  return {
    ok: true,
    text: `Tarea: ${title}`,
    detail: `${cap(day)}${r ? `, recordatorio a las ${r.time}` : ""}`,
    href: "/app/tasks",
    undo: () => {
      store().remove("tasks", t.id);
      if (r) store().remove("reminders", r.id);
    },
  };
}

function finishTask(title: string, today: ISODate): Outcome {
  const s = store();
  const pending = alive(s.tasks).filter((x) => !isSuspended(x) && !isDoneOn(x, today, s.settings.weekStartsOn));
  const t = findTask(title, pending);
  if (!t) return { ok: false, text: `No encontré la tarea "${title}"` };
  const before = { completedAt: t.completedAt, completions: t.completions, progress: t.progress, status: t.status };
  s.setTaskState(t.id, today, "done");
  return { ok: true, text: `Hecha: ${t.title}`, href: "/app/tasks", undo: () => store().update("tasks", t.id, before) };
}

function addTrade(a: Extract<VoiceAction, { type: "trade" }>, today: ISODate): Outcome {
  const s = store();
  if (!s.settings.showTrading) return { ok: false, text: "Tienes apagadas las opciones de trading" };
  const day = a.date ?? today;
  if (day > today) return { ok: false, text: "Ese día todavía no llega" };
  const had = s.settings.trading.days.includes(day);
  const old = s.settings.trading.results[day];
  const size = Math.abs(a.profit ?? 0);
  const profit = a.profit == null ? null : a.outcome === "sl" ? -size : a.outcome === "tp" ? size : a.profit;
  if (a.outcome || profit != null) s.setTradeResult(day, { outcome: a.outcome ?? old?.outcome ?? null, profit: profit ?? old?.profit ?? null });
  else if (!had) s.toggleTradedDay(day);
  const facts = [a.outcome && RESULT[a.outcome], profit != null && `${profit < 0 ? "-" : "+"}$${size.toLocaleString("es")}`].filter(Boolean);
  return {
    ok: true,
    text: `Operación de ${when(day, today)}`,
    detail: facts.join(" · ") || "Día marcado como operado",
    href: "/app/trading",
    undo: () => {
      const log = store().settings.trading;
      const results = Object.fromEntries(Object.entries(log.results).filter(([d]) => d !== day));
      if (old) results[day] = old;
      store().setSettings({ trading: { ...log, days: had ? log.days : log.days.filter((d) => d !== day), results } });
    },
  };
}

type SaidExercise = Extract<VoiceAction, { type: "workout" }>["exercises"][number];
function toEntry(e: SaidExercise): GymExerciseEntry {
  // "hice" loses its h when written down
  const name = e.name.replace(/^h?ice /i, "");
  const known = catalogFind(name);
  const muscle = known?.muscle ?? e.muscle;
  const cardio = muscle === "cardio";
  const reps = e.reps ? Math.round(e.reps) : 0;
  const weightKg = e.weight ? Number((e.unit === "lb" ? e.weight * LB : e.weight).toFixed(2)) : null;
  const sets = Math.max(1, Math.round(e.sets ?? 1));
  return {
    id: newEntryId(),
    name: known?.name ?? cap(name),
    muscle,
    calisthenics: known?.calisthenics ?? false,
    sets: !cardio && (reps || weightKg) ? Array.from({ length: sets }, () => ({ reps, weightKg })) : [],
    technique: 3,
    notes: "",
    cardio: cardio ? { minutes: e.minutes ? Math.round(e.minutes) : null, distanceKm: e.km ?? null, intensity: null } : null,
  };
}
const describe = (e: GymExerciseEntry) =>
  [
    e.name,
    e.sets.length > 0 && (e.sets[0].reps ? `${e.sets.length}×${e.sets[0].reps}` : `${e.sets.length} series`),
    e.sets[0]?.weightKg && `${e.sets[0].weightKg.toLocaleString("es", { maximumFractionDigits: 1 })} kg`,
    e.cardio?.minutes && `${e.cardio.minutes} min`,
    e.cardio?.distanceKm && `${e.cardio.distanceKm.toLocaleString("es")} km`,
  ]
    .filter(Boolean)
    .join(" ");

function addWorkout(a: Extract<VoiceAction, { type: "workout" }>, today: ISODate): Outcome {
  const s = store();
  const date = a.date ?? today;
  if (date > today) return { ok: false, text: "Ese día todavía no llega" };
  const exercises = cleanEntries(a.exercises.map(toEntry));
  const minutes = a.minutes ? Math.round(a.minutes) : null;
  const detail = exercises.map(describe).join(" · ") || (minutes ? `${minutes} min` : undefined);
  // what is said in several orders on the same day is one workout
  const same = alive(s.gymWorkouts)
    .filter((w) => w.date === date)
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
  if (same) {
    const before = { exercises: same.exercises, durationMin: same.durationMin };
    s.update("gymWorkouts", same.id, { exercises: [...same.exercises, ...exercises], durationMin: minutes ?? same.durationMin });
    return { ok: true, text: `Añadido al entreno de ${when(date, today)}`, detail, href: "/app/gym", undo: () => store().update("gymWorkouts", same.id, before) };
  }
  if (!allow("workouts")) return { ok: false, text: "Llegaste al límite de entrenos de este mes" };
  const groups = [...new Set(exercises.map((e) => MUSCLE_LABEL[e.muscle]))];
  const w = saveWorkout({ date, title: groups.slice(0, 3).join(" · ") || "Entrenamiento", notes: "", durationMin: minutes, exercises });
  return { ok: true, text: `Entreno de ${when(date, today)}`, detail, href: "/app/gym", undo: () => deleteWorkout(w.id) };
}

/** Carries out one order right away. Everything that writes can be undone. */
function run(a: VoiceAction, today: ISODate, go: (href: string) => void): Outcome {
  switch (a.type) {
    case "task":
      return addTask(a, today);
    case "task_done":
      return finishTask(a.title, today);
    case "trade":
      return addTrade(a, today);
    case "workout":
      return addWorkout(a, today);
    case "water": {
      const ml = Math.round(a.ml);
      store().patchWater(today, { addMl: ml });
      return {
        ok: true,
        text: `Agua: +${liters(ml)} L`,
        detail: `Hoy llevas ${liters(store().settings.water.days[today]?.ml ?? ml)} L`,
        href: "/app/gym",
        undo: () => store().patchWater(today, { addMl: -ml }),
      };
    }
    case "note": {
      const n = store().create("notes", { content: cap(a.text), tags: [] });
      return { ok: true, text: "Nota guardada", detail: n.content, href: "/app/notes", undo: () => store().remove("notes", n.id) };
    }
    case "open": {
      const p = VOICE_PAGES[a.page];
      if (!store().settings.showTrading && isTradingPath(p.href)) return { ok: false, text: "Tienes apagadas las opciones de trading" };
      go(p.href);
      return { ok: true, text: `Abriendo ${p.label}` };
    }
  }
}

export function runAll(actions: VoiceAction[], go: (href: string) => void): Outcome[] {
  const today = dayKey(new Date(), store().settings.timezone);
  return actions.map((a) => run(a, today, go));
}
