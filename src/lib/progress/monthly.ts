import type { Book, DailyGoal, GymWorkout, ISODate, MonthlySettings, ProgressArea, Recap, Task, TradingLog, TradingSession } from "@/types/domain";
import { dayKey, weekdayOfKey } from "@/lib/time";
import { createdDay, isDoneOn, isRecurring, isSuspended, occursOn } from "@/lib/store/task-logic";
import { doneSessions, mentalState, type Mental } from "@/lib/sessions/log";
import { isTrained } from "@/lib/gym/progress";
import { PROGRESS_AREAS, gymMonthTarget } from "@/lib/appearance";
import { elapsedDays, monthEnd, monthOf, monthRange, pinForScore, pinForTasks, type MonthKey, type PinTier } from "./pins";

/**
 * Monthly progress. Every month is measured on its own, only with real data the
 * user logged, and earns a pin per area plus an overall pin. Nothing is stored:
 * history is recomputed from the same data on every device.
 *
 * Areas count only when they apply: an area with nothing to measure in a month
 * (no tasks due, no goals set, a module never used) is left out of the average
 * instead of counting as zero.
 */

export const AREA_LABEL: Record<ProgressArea, string> = {
  tasks: "Tareas",
  goals: "Objetivos diarios",
  gym: "Gym",
  reading: "Lectura",
  journal: "Diario de trading",
};

export const AREA_HELP: Record<ProgressArea, string> = {
  tasks: "Tareas completadas sobre las que tocaban en el mes (recurrentes por día, semanales una vez por semana, puntuales con fecha y las pendientes sin fecha creadas ese mes). Las suspendidas no cuentan. El pin del mes sale de las tareas completadas: 3 Bronce, 5 Plata, 7 Oro, 10 Diamante.",
  goals: "Objetivos diarios cumplidos sobre los que te pusiste. Es solo informativo: no sube ni baja el porcentaje del mes.",
  gym: "Días entrenados frente a tu meta semanal. El pin es el de Gym Zone.",
  reading: "Días con al menos 1 minuto de lectura medida frente a tu meta semanal.",
  journal: "Días tradeados frente a tu objetivo mensual o, si no tienes, a los días de mercado. El estado mental sale de lo que sentiste en las sesiones realizadas y no cambia el porcentaje.",
};

/** Daily goals are shown but never move the month's score: setting one must not cost anything. */
export const countsInScore = (id: ProgressArea) => id !== "goals";

export interface AreaResult {
  id: ProgressArea;
  label: string;
  /** 0-1, null when there is nothing to measure */
  score: number | null;
  done: number;
  total: number;
  detail: string;
  pin: PinTier | null;
}

export interface MonthResult {
  month: MonthKey;
  current: boolean;
  /** average of the areas that apply (daily goals never do), null when none applies */
  score: number | null;
  /** pin of the month: earned by tasks completed (3 Bronce, 5 Plata, 7 Oro, 10 Diamante) */
  pin: PinTier | null;
  /** tasks completed in the month */
  tasksDone: number;
  areas: AreaResult[];
  /** state of mind of the sessions done in the month, null without feelings */
  mental: Mental | null;
  daysElapsed: number;
  daysInMonth: number;
}

export interface MonthlyInput {
  tasks: Task[];
  goals: DailyGoal[];
  workouts: GymWorkout[];
  /** Gym Zone pin of each month */
  gymPins: Map<MonthKey, PinTier | null>;
  books: Book[];
  recaps: Recap[];
  sessions: TradingSession[];
  /** sessions with what was done in them, deleted ones included */
  logged: TradingSession[];
  /** days marked as traded and the monthly goal */
  trading: TradingLog;
  tz: string;
  today: ISODate;
  weekStartsOn: 0 | 1;
  settings: MonthlySettings;
}

const ratio = (done: number, total: number) => (total > 0 ? Math.min(1, done / total) : null);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function tasksArea(tasks: Task[], m: MonthKey, days: ISODate[], today: ISODate, tz: string, weekStartsOn: 0 | 1) {
  let done = 0,
    total = 0;
  for (const t of tasks) {
    if (isSuspended(t)) continue;
    if (isRecurring(t)) {
      for (const d of days) {
        if (!occursOn(t, d, weekStartsOn, tz)) continue;
        total++;
        if (isDoneOn(t, d, weekStartsOn)) done++;
      }
    } else if (t.completedAt) {
      if (monthOf(dayKey(new Date(t.completedAt), tz)) === m) {
        total++;
        done++;
      }
    } else if (t.dueDate) {
      // pending with a due date: it was owed in the month it was due
      if (monthOf(t.dueDate) === m && t.dueDate <= today) total++;
    } else {
      // pending without a due date: it belongs to the month it was created in and is
      // never carried to the next one, so months do not mix
      if (monthOf(createdDay(t, tz)) === m) total++;
    }
  }
  return { done, total, detail: total ? `${done} de ${total} completadas` : "Sin tareas este mes" };
}

function tradingDays(sessions: TradingSession[], days: ISODate[]) {
  const active = sessions.filter((s) => s.enabled);
  return days.filter((d) => {
    const wd = weekdayOfKey(d);
    return active.length ? active.some((s) => s.days.includes(wd)) : wd >= 1 && wd <= 5;
  });
}

export function computeMonth(input: MonthlyInput, m: MonthKey): MonthResult {
  const { today, settings } = input;
  const days = elapsedDays(m, today);
  const daysInMonth = Number(monthEnd(m).slice(8));
  const weeks = days.length / 7;
  const areas: AreaResult[] = [];
  // A module counts from the month you started using it, not before.
  const since = (dates: string[]) => dates.reduce<string | null>((a, d) => (a == null || d < a ? d : a), null);
  const gymSince = since(input.workouts.filter(isTrained).map((w) => w.date));
  const readSince = since(input.books.flatMap((b) => Object.keys(b.readingLog ?? {})));
  const journalSince = since(input.trading.days.filter((d) => d <= today));
  const started = (first: string | null) => first != null && monthOf(first) <= m;
  const taskStats = tasksArea(input.tasks, m, days, today, input.tz, input.weekStartsOn);

  for (const id of PROGRESS_AREAS) {
    if (countsInScore(id) && !settings.areas[id]) continue;
    let done = 0,
      total = 0,
      detail = "",
      pin: PinTier | null | undefined;
    switch (id) {
      case "tasks":
        ({ done, total, detail } = taskStats);
        pin = pinForTasks(done);
        break;
      case "goals": {
        const g = input.goals.filter((x) => monthOf(x.date) === m && x.date <= today);
        total = g.length;
        done = g.filter((x) => x.done).length;
        detail = total ? `${done} de ${total} cumplidos` : "Sin objetivos este mes";
        break;
      }
      case "gym": {
        if (!started(gymSince) || !days.length) break;
        done = input.workouts.filter((w) => monthOf(w.date) === m && w.date <= today && isTrained(w)).length;
        // the month's goal, counted up to today while the month is running
        const goal = gymMonthTarget(settings, daysInMonth);
        total = Math.max(1, Math.round((goal * days.length) / daysInMonth));
        detail = `${plural(done, "entrenamiento", "entrenamientos")} · meta ${goal} al mes`;
        pin = input.gymPins.get(m) ?? null;
        break;
      }
      case "reading": {
        if (!started(readSince) || !days.length) break;
        let seconds = 0;
        const read = days.filter((d) => {
          const s = input.books.reduce((a, b) => a + (b.readingLog?.[d] ?? 0), 0);
          seconds += s;
          return s >= 60;
        }).length;
        done = read;
        total = Math.max(1, Math.round(settings.readingDaysPerWeek * weeks));
        detail = `${plural(read, "día", "días")} leyendo · ${Math.round(seconds / 60)} min · meta ${total} días`;
        break;
      }
      case "journal": {
        if (!started(journalSince)) break;
        const { goal } = input.trading;
        done = input.trading.days.filter((d) => monthOf(d) === m && d <= today).length;
        // like the gym: the goal counts up to today while the month is running
        total = goal ? Math.max(1, Math.round((goal * days.length) / daysInMonth)) : tradingDays(input.sessions, days).length;
        detail = `${plural(done, "día tradeado", "días tradeados")} · ${goal ? `meta ${goal} al mes` : plural(total, "día de mercado", "días de mercado")}`;
        break;
      }
    }
    const score = ratio(done, total);
    areas.push({ id, label: AREA_LABEL[id], score, done, total, detail: detail || "Sin datos todavía", pin: pin !== undefined ? pin : pinForScore(score) });
  }

  const scored = areas.filter((a) => countsInScore(a.id) && a.score != null);
  const score = scored.length ? scored.reduce((s, a) => s + a.score!, 0) / scored.length : null;
  return { month: m, current: m === monthOf(today), score, pin: pinForTasks(taskStats.done), tasksDone: taskStats.done, areas, mental: mentalState(doneSessions(input.logged).filter((x) => monthOf(x.day) === m)), daysElapsed: days.length, daysInMonth };
}

/** First month with any data, so the history starts where the user started. */
function firstMonth(input: MonthlyInput): MonthKey {
  const cur = monthOf(input.today);
  const keys = [
    ...input.tasks.map((t) => createdDay(t, input.tz)),
    ...input.goals.map((g) => g.date),
    ...input.workouts.map((w) => w.date),
    ...input.books.flatMap((b) => Object.keys(b.readingLog ?? {})),
    ...input.recaps.map((r) => r.date),
    ...input.trading.days,
  ].filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && k <= input.today);
  return keys.length ? monthOf(keys.sort()[0]) : cur;
}

/** All months from the first one with data to the current one, newest first. */
export function computeHistory(input: MonthlyInput): MonthResult[] {
  return monthRange(firstMonth(input), monthOf(input.today), 36)
    .map((m) => computeMonth(input, m))
    .reverse();
}

