import type { Book, GymGoal, GymWorkout, ISODate, MonthlySettings, Recap, TradingSession } from "@/types/domain";
import { computeStats, isTrained, totalReps } from "@/lib/gym/progress";
import { MUSCLE_LABEL } from "@/lib/gym/catalog";
import { gymMonthTarget } from "@/lib/appearance";
import type { MonthResult } from "@/lib/progress/monthly";
import { PIN_META, monthLabel, monthOf, nextTaskPin, type PinTier } from "@/lib/progress/pins";

/** Everything the share card shows, taken from the same data as "Mi progreso". */
export interface ShareSummary {
  monthLabel: string;
  current: boolean;
  daysElapsed: number;
  daysInMonth: number;
  /** 0-1, null when no area applies */
  score: number | null;
  pin: PinTier | null;
  tasksDone: number;
  /** "Te faltan 2 para Plata", or null at the top pin */
  nextPin: string | null;
  workouts: number;
  workoutMinutes: number;
  gymPin: PinTier | null;
  /** days with a trading session logged: a session checklist ticked or a recap written */
  tradingDays: number;
  recaps: number;
  readingMinutes: number;
  /** pins earned this month, overall first */
  pins: { label: string; tier: PinTier }[];
  name: string;
  /** only the gym, for the "Solo gym" card */
  gym?: GymShare;
}

export interface GymShare {
  workouts: number;
  monthTarget: number;
  minutes: number;
  sets: number;
  reps: number;
  weekStreak: number;
  level: number;
  xpMonth: number;
  pin: PinTier | null;
  /** "120 XP para Plata", or null at the top pin */
  nextPin: string | null;
  /** most trained muscle groups this month, by sets */
  topMuscles: string[];
}

export interface ShareInput {
  workouts: GymWorkout[];
  recaps: Recap[];
  sessions: TradingSession[];
  books: Book[];
  today: ISODate;
  tz: string;
  name: string;
  /** for the gym card */
  goals?: GymGoal[];
  monthly?: MonthlySettings;
  weekStartsOn?: 0 | 1;
}

const inMonth = (d: string, m: string, today: ISODate) => monthOf(d) === m && d <= today;

export function buildShareSummary(month: MonthResult, input: ShareInput): ShareSummary {
  const m = month.month;
  const { today } = input;

  const trained = input.workouts.filter((w) => inMonth(w.date, m, today) && isTrained(w));
  const recapDays = new Set(input.recaps.filter((r) => inMonth(r.date, m, today)).map((r) => r.date));
  const tradingDays = new Set(recapDays);
  for (const s of input.sessions)
    for (const [d, ids] of Object.entries(s.checklistDone ?? {})) if (ids.length && inMonth(d, m, today)) tradingDays.add(d);

  let readingSeconds = 0;
  for (const b of input.books) for (const [d, s] of Object.entries(b.readingLog ?? {})) if (inMonth(d, m, today)) readingSeconds += s;

  const gym = month.areas.find((a) => a.id === "gym");
  const next = nextTaskPin(month.tasksDone);
  const pins: { label: string; tier: PinTier }[] = [];
  if (month.pin) pins.push({ label: "Mes", tier: month.pin });
  for (const a of month.areas) if (a.pin && a.id !== "tasks") pins.push({ label: a.label, tier: a.pin });

  return {
    monthLabel: monthLabel(m, { year: true }),
    current: month.current,
    daysElapsed: month.daysElapsed,
    daysInMonth: month.daysInMonth,
    score: month.score,
    pin: month.pin,
    tasksDone: month.tasksDone,
    nextPin: next ? `Te ${next.left === 1 ? "falta 1 tarea" : `faltan ${next.left} tareas`} para ${PIN_META[next.id].name}` : null,
    workouts: trained.length,
    workoutMinutes: trained.reduce((a, w) => a + (w.durationMin ?? 0), 0),
    gymPin: gym?.pin ?? null,
    tradingDays: tradingDays.size,
    recaps: recapDays.size,
    readingMinutes: Math.round(readingSeconds / 60),
    pins,
    name: input.name.trim(),
    gym: buildGymShare(month, input),
  };
}

/** The gym part of the month, as Gym Zone shows it (same XP, pin and goal). */
export function buildGymShare(month: MonthResult, input: ShareInput): GymShare | undefined {
  const { today } = input;
  if (!input.monthly) return undefined;
  const m = month.month;
  const stats = computeStats(input.workouts, input.goals ?? [], today, input.weekStartsOn ?? 1, input.tz);
  const gm = m === stats.monthPin.month ? stats.monthPin : stats.pinHistory.find((h) => h.month === m);
  const trained = input.workouts.filter((w) => inMonth(w.date, m, today) && isTrained(w));
  let sets = 0;
  let reps = 0;
  const byMuscle = new Map<string, number>();
  for (const w of trained)
    for (const e of w.exercises) {
      sets += e.sets.length;
      reps += totalReps(e);
      const label = MUSCLE_LABEL[e.muscle];
      byMuscle.set(label, (byMuscle.get(label) ?? 0) + Math.max(1, e.sets.length));
    }
  const next = gm?.next ?? null;
  return {
    workouts: trained.length,
    monthTarget: gymMonthTarget(input.monthly, month.daysInMonth),
    minutes: trained.reduce((a, w) => a + (w.durationMin ?? 0), 0),
    sets,
    reps,
    weekStreak: stats.weekStreak,
    level: stats.level.level,
    xpMonth: gm?.xp ?? 0,
    pin: gm?.pin ?? null,
    nextPin: next ? `${Math.max(0, next.xp - (gm?.xp ?? 0))} XP para ${PIN_META[next.id].name}` : null,
    topMuscles: [...byMuscle.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k),
  };
}
