import type { GymExerciseEntry, GymGoal, GymWorkout, ISODate, MuscleGroup } from "@/types/domain";
import { MUSCLES, entryName } from "./catalog";
import { dayKey } from "@/lib/time";
import { monthOf, type MonthKey, type PinTier } from "@/lib/progress/pins";

/**
 * Gym Zone progression. Pure and deterministic: everything is derived from the
 * logged workouts and goals, so it is identical on every device.
 * XP rewards consistency, logging, technique, goals and gradual personal
 * progress. Body weight, height or appearance are never inputs.
 */

/* --------------------------------- dates --------------------------------- */
const toUTC = (k: ISODate) => {
  const [y, m, d] = k.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromUTC = (t: number): ISODate => new Date(t).toISOString().slice(0, 10);
export const addDays = (k: ISODate, n: number) => fromUTC(toUTC(k) + n * 86400000);
/** First day of the week containing k. */
export function weekStart(k: ISODate, weekStartsOn: 0 | 1): ISODate {
  const dow = new Date(toUTC(k)).getUTCDay();
  const back = (dow - weekStartsOn + 7) % 7;
  return addDays(k, -back);
}
export const daysBetween = (a: ISODate, b: ISODate) => Math.round((toUTC(b) - toUTC(a)) / 86400000);

/* ---------------------------------- XP ----------------------------------- */
export const XP = {
  workout: 50,
  exercise: 10,
  technique: 5,
  progress: 15,
  consistentWeek: 40,
  strongWeek: 20,
  goal: 100,
  cardio: 10,
} as const;
const MAX_COUNTED_WORKOUTS_PER_DAY = 2;
const MAX_COUNTED_EXERCISES = 12;

export type XpKind = "workout" | "exercise" | "technique" | "progress" | "week" | "goal" | "cardio" | "achievement";
export interface XpEvent {
  date: ISODate;
  label: string;
  xp: number;
  kind: XpKind;
}

/** Comparable "performance" of one exercise in one session. */
export function entryScore(e: GymExerciseEntry): number {
  const weighted = e.sets.some((s) => (s.weightKg ?? 0) > 0);
  if (weighted) return Math.max(0, ...e.sets.map((s) => s.reps * (s.weightKg ?? 0)));
  return e.sets.reduce((a, s) => a + s.reps, 0);
}
export const totalReps = (e: GymExerciseEntry) => e.sets.reduce((a, s) => a + s.reps, 0);
export const bestWeight = (e: GymExerciseEntry) => Math.max(0, ...e.sets.map((s) => s.weightKg ?? 0));
export const exKey = (name: string) => name.trim().toLowerCase();
const hasData = (e: GymExerciseEntry) => e.sets.length > 0 || !!(e.cardio && (e.cardio.minutes || e.cardio.distanceKm));
/** A workout with real training data (sets, cardio or a duration). Empty logs count for nothing. */
export const isTrained = (w: GymWorkout) => w.durationMin != null || w.exercises.some(hasData);

/* -------------------------------- levels --------------------------------- */
/** XP needed to go from `level` to `level + 1`. */
export const levelStep = (level: number) => 100 + 50 * (level - 1);
export function levelInfo(xp: number) {
  let level = 1;
  let rest = Math.max(0, xp);
  while (rest >= levelStep(level)) {
    rest -= levelStep(level);
    level++;
  }
  return { level, into: rest, needed: levelStep(level), pct: rest / levelStep(level) };
}

/* --------------------------------- stats --------------------------------- */
export interface MuscleStat {
  id: MuscleGroup;
  label: string;
  workouts: number;
  sets: number;
  setsRecent: number;
  lastDate: ISODate | null;
  /** sets per week, oldest first (last 8 weeks) */
  weekly: { week: ISODate; sets: number }[];
  exercises: { name: string; count: number }[];
  /** progression level 1-10 from accumulated sets */
  level: number;
  levelPct: number;
}

export interface ExerciseSession {
  date: ISODate;
  workoutId: string;
  sets: number;
  reps: number;
  bestWeight: number;
  technique: number;
  score: number;
}

export interface GymStats {
  workouts: number;
  exercises: number;
  sets: number;
  reps: number;
  xp: number;
  xpEvents: XpEvent[];
  level: ReturnType<typeof levelInfo>;
  consistentWeeks: number;
  weekStreak: number;
  bestWeekStreak: number;
  improvements: number;
  techniqueAvg: number | null;
  techniqueRecent: number | null;
  perfectTechnique: number;
  calisthenics: number;
  withNotes: number;
  goalsAchieved: number;
  musclesTrained: number;
  cardioSessions: number;
  cardioMinutes: number;
  cardioKm: number;
  lastWorkout: GymWorkout | null;
  thisWeek: number;
  weekly: { week: ISODate; workouts: number }[];
  muscles: MuscleStat[];
  exerciseHistory: Map<string, { name: string; muscle: MuscleGroup; sessions: ExerciseSession[] }>;
  achievements: AchievementState[];
  /** this month's pin (months start from zero) */
  monthPin: GymMonth;
  /** one entry per month with training, newest first (current month always included) */
  pinHistory: GymMonth[];
}

const SET_LEVELS = [0, 10, 25, 50, 90, 140, 200, 280, 380, 500];

export function computeStats(workoutsIn: GymWorkout[], goals: GymGoal[], today: ISODate, weekStartsOn: 0 | 1, tz: string): GymStats {
  const workouts = [...workoutsIn].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const events: XpEvent[] = [];
  const perDay = new Map<ISODate, number>();
  const best = new Map<string, number>();
  const history: GymStats["exerciseHistory"] = new Map();
  const weekCount = new Map<ISODate, number>();
  let exercises = 0,
    sets = 0,
    reps = 0,
    improvements = 0,
    techSum = 0,
    techN = 0,
    perfect = 0,
    calis = 0,
    withNotes = 0,
    cardioSessions = 0,
    cardioMinutes = 0,
    cardioKm = 0;
  const allEntries: { date: ISODate; e: GymExerciseEntry }[] = [];

  for (const w of workouts) {
    const n = (perDay.get(w.date) ?? 0) + 1;
    perDay.set(w.date, n);
    // a workout earns XP only with real training data (sets, cardio or a duration)
    const trained = w.durationMin != null || w.exercises.some(hasData);
    if (trained && n <= MAX_COUNTED_WORKOUTS_PER_DAY) events.push({ date: w.date, label: "Entrenamiento completado", xp: XP.workout, kind: "workout" });
    const wk = weekStart(w.date, weekStartsOn);
    if (trained) weekCount.set(wk, (weekCount.get(wk) ?? 0) + 1);
    if (w.notes.trim()) withNotes++;
    w.exercises.forEach((e, i) => {
      if (e.muscle === "cardio") {
        const c = e.cardio;
        if (!c || !(c.minutes || c.distanceKm)) return;
        cardioSessions++;
        cardioMinutes += c.minutes ?? 0;
        cardioKm += c.distanceKm ?? 0;
        if (i < MAX_COUNTED_EXERCISES) {
          events.push({ date: w.date, label: `Cardio: ${e.name || "sesión"}`, xp: XP.exercise, kind: "cardio" });
          if ((c.minutes ?? 0) >= 20) events.push({ date: w.date, label: `Cardio de 20+ min: ${e.name || "sesión"}`, xp: XP.cardio, kind: "cardio" });
        }
        return;
      }
      if (!e.sets.length) return;
      const name = entryName(e);
      exercises++;
      sets += e.sets.length;
      reps += totalReps(e);
      techSum += e.technique;
      techN++;
      if (e.technique === 5) perfect++;
      if (e.calisthenics) calis++;
      allEntries.push({ date: w.date, e });
      if (i < MAX_COUNTED_EXERCISES) {
        events.push({ date: w.date, label: `Ejercicio registrado: ${name}`, xp: XP.exercise, kind: "exercise" });
        if (e.technique >= 4) events.push({ date: w.date, label: `Técnica cuidada: ${name}`, xp: XP.technique, kind: "technique" });
      }
      const k = exKey(name);
      const score = entryScore(e);
      const prev = best.get(k);
      // gradual progress only counts with correct technique (3+)
      if (prev != null && score > prev && e.technique >= 3) {
        improvements++;
        events.push({ date: w.date, label: `Progreso personal: ${name}`, xp: XP.progress, kind: "progress" });
      }
      if (prev == null || score > prev) best.set(k, score);
      const h = history.get(k) ?? { name, muscle: e.muscle, sessions: [] };
      h.sessions.push({ date: w.date, workoutId: w.id, sets: e.sets.length, reps: totalReps(e), bestWeight: bestWeight(e), technique: e.technique, score });
      history.set(k, h);
    });
  }

  // consistency: weeks with 2+ workouts (rest days are part of training)
  const curWeek = weekStart(today, weekStartsOn);
  const weeks = [...weekCount.keys()].sort();
  let consistentWeeks = 0,
    bestWeekStreak = 0,
    run = 0,
    prevWk: ISODate | null = null;
  for (const wk of weeks) {
    const c = weekCount.get(wk)!;
    if (c >= 2) {
      consistentWeeks++;
      events.push({ date: addDays(wk, 6) > today ? today : addDays(wk, 6), label: "Semana constante (2+ entrenamientos)", xp: XP.consistentWeek, kind: "week" });
      if (c >= 3) events.push({ date: addDays(wk, 6) > today ? today : addDays(wk, 6), label: "Semana sólida (3+ entrenamientos)", xp: XP.strongWeek, kind: "week" });
      run = prevWk && daysBetween(prevWk, wk) === 7 ? run + 1 : 1;
      prevWk = wk;
      bestWeekStreak = Math.max(bestWeekStreak, run);
    } else {
      run = 0;
      prevWk = null;
    }
  }
  // current streak: consecutive consistent weeks ending this week (or last week, if this one is still open)
  let weekStreak = 0;
  {
    let wk = (weekCount.get(curWeek) ?? 0) >= 2 ? curWeek : addDays(curWeek, -7);
    while ((weekCount.get(wk) ?? 0) >= 2) {
      weekStreak++;
      wk = addDays(wk, -7);
    }
  }

  const goalsAchieved = goals.filter((g) => g.achievedAt).length;
  for (const g of goals) if (g.achievedAt) events.push({ date: dayKey(new Date(g.achievedAt), tz), label: `Objetivo cumplido: ${g.title}`, xp: XP.goal, kind: "goal" });

  // muscles
  const recentFrom = addDays(today, -13);
  const weeks8 = Array.from({ length: 8 }, (_, i) => addDays(curWeek, -7 * (7 - i)));
  const muscles: MuscleStat[] = MUSCLES.map(({ id, label }) => {
    const ws = workouts.filter((w) => w.exercises.some((e) => e.muscle === id && e.sets.length));
    const entries = allEntries.filter((x) => x.e.muscle === id);
    const totalSets = entries.reduce((a, x) => a + x.e.sets.length, 0);
    const exMap = new Map<string, { name: string; count: number }>();
    for (const x of entries) {
      const k = exKey(entryName(x.e));
      const v = exMap.get(k) ?? { name: entryName(x.e), count: 0 };
      v.count++;
      exMap.set(k, v);
    }
    let level = 1;
    while (level < SET_LEVELS.length && totalSets >= SET_LEVELS[level]) level++;
    const lo = SET_LEVELS[level - 1];
    const hi = SET_LEVELS[level] ?? lo;
    return {
      id,
      label,
      workouts: ws.length,
      sets: totalSets,
      setsRecent: entries.filter((x) => x.date >= recentFrom && x.date <= today).reduce((a, x) => a + x.e.sets.length, 0),
      lastDate: ws.length ? ws[ws.length - 1].date : null,
      weekly: weeks8.map((week) => ({
        week,
        sets: entries.filter((x) => weekStart(x.date, weekStartsOn) === week).reduce((a, x) => a + x.e.sets.length, 0),
      })),
      exercises: [...exMap.values()].sort((a, b) => b.count - a.count),
      level,
      levelPct: hi > lo ? (totalSets - lo) / (hi - lo) : 1,
    };
  });

  const recent = allEntries.slice(-10);
  const partial = {
    workouts: workouts.length,
    exercises,
    sets,
    reps,
    consistentWeeks,
    weekStreak,
    bestWeekStreak,
    improvements,
    techniqueAvg: techN ? techSum / techN : null,
    techniqueRecent: recent.length ? recent.reduce((a, x) => a + x.e.technique, 0) / recent.length : null,
    perfectTechnique: perfect,
    calisthenics: calis,
    withNotes,
    goalsAchieved,
    musclesTrained: muscles.filter((m) => m.sets > 0).length,
    cardioSessions,
    cardioMinutes,
    cardioKm: Math.round(cardioKm * 10) / 10,
  };

  const achievements = ACHIEVEMENTS.map((a) => ({ ...a, unlocked: a.test(partial) }));
  for (const a of achievements) if (a.unlocked) events.push({ date: today, label: `Logro: ${a.title}`, xp: a.xp, kind: "achievement" });
  const xp = events.reduce((s, e) => s + e.xp, 0);

  return {
    ...partial,
    xp,
    xpEvents: events.sort((a, b) => b.date.localeCompare(a.date)),
    level: levelInfo(xp),
    lastWorkout: workouts.length ? workouts[workouts.length - 1] : null,
    thisWeek: weekCount.get(curWeek) ?? 0,
    weekly: Array.from({ length: 12 }, (_, i) => {
      const week = addDays(curWeek, -7 * (11 - i));
      return { week, workouts: weekCount.get(week) ?? 0 };
    }),
    muscles,
    exerciseHistory: history,
    achievements,
    ...monthlyPins(workouts, events, today, weekStartsOn),
  };
}

/* ------------------------------ achievements ------------------------------ */
type Partial_ = Pick<
  GymStats,
  | "workouts"
  | "exercises"
  | "consistentWeeks"
  | "bestWeekStreak"
  | "improvements"
  | "perfectTechnique"
  | "calisthenics"
  | "withNotes"
  | "goalsAchieved"
  | "musclesTrained"
  | "techniqueRecent"
  | "cardioSessions"
>;

export interface Achievement {
  id: string;
  title: string;
  description: string;
  xp: number;
  icon: "spark" | "flame" | "target" | "medal" | "body" | "star" | "book" | "trend" | "calendar";
  test: (s: Partial_) => boolean;
}
export type AchievementState = Achievement & { unlocked: boolean };

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-workout", title: "Primer paso", description: "Registra tu primer entrenamiento.", xp: 25, icon: "spark", test: (s) => s.workouts >= 1 },
  { id: "workouts-10", title: "En marcha", description: "10 entrenamientos completados.", xp: 50, icon: "flame", test: (s) => s.workouts >= 10 },
  { id: "workouts-25", title: "Hábito formado", description: "25 entrenamientos completados.", xp: 100, icon: "flame", test: (s) => s.workouts >= 25 },
  { id: "workouts-50", title: "Medio centenar", description: "50 entrenamientos completados.", xp: 150, icon: "medal", test: (s) => s.workouts >= 50 },
  { id: "workouts-100", title: "Centurión", description: "100 entrenamientos completados.", xp: 250, icon: "medal", test: (s) => s.workouts >= 100 },
  { id: "week-1", title: "Semana constante", description: "Entrena 2 o más días en una misma semana.", xp: 40, icon: "calendar", test: (s) => s.consistentWeeks >= 1 },
  { id: "weeks-4", title: "Un mes de constancia", description: "4 semanas constantes seguidas.", xp: 120, icon: "calendar", test: (s) => s.bestWeekStreak >= 4 },
  { id: "weeks-12", title: "Trimestre imparable", description: "12 semanas constantes seguidas.", xp: 250, icon: "calendar", test: (s) => s.bestWeekStreak >= 12 },
  { id: "full-body", title: "Cuerpo completo", description: "Entrena los 7 grupos musculares.", xp: 80, icon: "body", test: (s) => s.musclesTrained >= 7 },
  { id: "technique-10", title: "Técnica impecable", description: "10 ejercicios con técnica perfecta (5/5).", xp: 80, icon: "star", test: (s) => s.perfectTechnique >= 10 },
  { id: "technique-focus", title: "Control total", description: "Media de técnica 4+ en tus últimos 10 ejercicios.", xp: 60, icon: "star", test: (s) => (s.techniqueRecent ?? 0) >= 4 && s.exercises >= 10 },
  { id: "progress-5", title: "Progreso gradual", description: "5 mejoras personales con buena técnica.", xp: 75, icon: "trend", test: (s) => s.improvements >= 5 },
  { id: "progress-25", title: "Evolución constante", description: "25 mejoras personales con buena técnica.", xp: 150, icon: "trend", test: (s) => s.improvements >= 25 },
  { id: "calisthenics-10", title: "Dueño de tu cuerpo", description: "10 ejercicios de calistenia registrados.", xp: 60, icon: "body", test: (s) => s.calisthenics >= 10 },
  { id: "first-goal", title: "Meta alcanzada", description: "Cumple tu primer objetivo.", xp: 50, icon: "target", test: (s) => s.goalsAchieved >= 1 },
  { id: "goals-5", title: "Cazador de metas", description: "Cumple 5 objetivos.", xp: 120, icon: "target", test: (s) => s.goalsAchieved >= 5 },
  { id: "cardio-10", title: "Corazón fuerte", description: "10 sesiones de cardio registradas.", xp: 60, icon: "flame", test: (s) => s.cardioSessions >= 10 },
  { id: "journal-10", title: "Diario de entreno", description: "10 entrenamientos con notas.", xp: 40, icon: "book", test: (s) => s.withNotes >= 10 },
];

/* ------------------------------ monthly pins ------------------------------ */
/**
 * Gym Zone pins are monthly: each month is measured only with its own workouts
 * and XP (achievements, which are lifetime, do not count), so every month earns
 * its own pin and past months form a collection.
 */
export interface Challenge {
  label: string;
  current: number;
  target: number;
  /** display format */
  unit?: string;
}

export interface GymMonthMetrics {
  workouts: number;
  sets: number;
  reps: number;
  consistentWeeks: number;
  muscles: number;
  techniqueAvg: number | null;
  improvements: number;
  cardio: number;
  xp: number;
}

export interface GymPinRule {
  id: PinTier;
  xp: number;
  challenges: (m: GymMonthMetrics) => Challenge[];
}

const tech = (m: GymMonthMetrics) => Math.round((m.techniqueAvg ?? 0) * 10) / 10;
export const GYM_PINS: GymPinRule[] = [
  { id: "bronze", xp: 0, challenges: (m) => [{ label: "Entrenamientos del mes", current: m.workouts, target: 1 }] },
  { id: "silver", xp: 400, challenges: (m) => [{ label: "Entrenamientos del mes", current: m.workouts, target: 4 }] },
  {
    id: "gold",
    xp: 900,
    challenges: (m) => [
      { label: "Entrenamientos del mes", current: m.workouts, target: 8 },
      { label: "Semanas constantes (2+)", current: m.consistentWeeks, target: 2 },
    ],
  },
  {
    id: "platinum",
    xp: 1500,
    challenges: (m) => [
      { label: "Entrenamientos del mes", current: m.workouts, target: 10 },
      { label: "Semanas constantes (2+)", current: m.consistentWeeks, target: 3 },
      { label: "Grupos musculares trabajados", current: m.muscles, target: 5 },
    ],
  },
  {
    id: "diamond",
    xp: 2200,
    challenges: (m) => [
      { label: "Entrenamientos del mes", current: m.workouts, target: 12 },
      { label: "Semanas constantes (2+)", current: m.consistentWeeks, target: 4 },
      { label: "Grupos musculares trabajados", current: m.muscles, target: 6 },
      { label: "Técnica media del mes", current: tech(m), target: 3.5, unit: "/5" },
    ],
  },
  {
    id: "elite",
    xp: 3000,
    challenges: (m) => [
      { label: "Entrenamientos del mes", current: m.workouts, target: 16 },
      { label: "Semanas constantes (2+)", current: m.consistentWeeks, target: 4 },
      { label: "Grupos musculares trabajados", current: m.muscles, target: 7 },
      { label: "Técnica media del mes", current: tech(m), target: 4, unit: "/5" },
      { label: "Mejoras personales con buena técnica", current: m.improvements, target: 3 },
    ],
  },
];

export const challengeDone = (c: Challenge) => c.current >= c.target;

export interface GymMonth extends GymMonthMetrics {
  month: MonthKey;
  /** null: no pin yet this month */
  pin: PinTier | null;
  next: GymPinRule | null;
  /** XP progress toward the next pin (0-1) */
  xpPct: number;
  nextChallenges: (Challenge & { done: boolean })[];
  /** the month is still running: the pin can still go up */
  current: boolean;
}

export function gymPinFor(m: GymMonthMetrics): { pin: PinTier | null; next: GymPinRule | null } {
  let idx = -1;
  for (let i = 0; i < GYM_PINS.length; i++) {
    const r = GYM_PINS[i];
    if (m.xp >= r.xp && r.challenges(m).every(challengeDone)) idx = i;
    else break;
  }
  return { pin: idx >= 0 ? GYM_PINS[idx].id : null, next: GYM_PINS[idx + 1] ?? null };
}

function monthMetrics(workouts: GymWorkout[], events: XpEvent[], month: MonthKey, weekStartsOn: 0 | 1): GymMonthMetrics {
  const ws = workouts.filter((w) => monthOf(w.date) === month && (w.durationMin != null || w.exercises.some(hasData)));
  const perWeek = new Map<ISODate, number>();
  for (const w of ws) perWeek.set(weekStart(w.date, weekStartsOn), (perWeek.get(weekStart(w.date, weekStartsOn)) ?? 0) + 1);
  const strength = ws.flatMap((w) => w.exercises.filter((e) => e.muscle !== "cardio" && e.sets.length));
  const ev = events.filter((e) => monthOf(e.date) === month && e.kind !== "achievement");
  return {
    workouts: ws.length,
    sets: strength.reduce((a, e) => a + e.sets.length, 0),
    reps: strength.reduce((a, e) => a + totalReps(e), 0),
    consistentWeeks: [...perWeek.values()].filter((n) => n >= 2).length,
    muscles: new Set(strength.map((e) => e.muscle)).size,
    techniqueAvg: strength.length ? strength.reduce((a, e) => a + e.technique, 0) / strength.length : null,
    improvements: ev.filter((e) => e.kind === "progress").length,
    cardio: ws.reduce((a, w) => a + w.exercises.filter((e) => e.muscle === "cardio" && hasData(e)).length, 0),
    xp: ev.reduce((a, e) => a + e.xp, 0),
  };
}

export function gymMonth(workouts: GymWorkout[], events: XpEvent[], month: MonthKey, today: ISODate, weekStartsOn: 0 | 1 = 1): GymMonth {
  const m = monthMetrics(workouts, events, month, weekStartsOn);
  const { pin, next } = gymPinFor(m);
  const cur = pin ? GYM_PINS.find((r) => r.id === pin)! : null;
  const from = cur?.xp ?? 0;
  return {
    ...m,
    month,
    pin,
    next,
    xpPct: next ? Math.min(1, Math.max(0, next.xp > from ? (m.xp - from) / (next.xp - from) : m.xp > 0 ? 1 : 0)) : 1,
    nextChallenges: next ? next.challenges(m).map((c) => ({ ...c, done: challengeDone(c) })) : [],
    current: month === monthOf(today),
  };
}

function monthlyPins(workouts: GymWorkout[], events: XpEvent[], today: ISODate, weekStartsOn: 0 | 1) {
  const cur = monthOf(today);
  const months = [...new Set([cur, ...workouts.map((w) => monthOf(w.date)).filter((m) => m <= cur)])].sort().reverse();
  const pinHistory = months.map((m) => gymMonth(workouts, events, m, today, weekStartsOn));
  return { monthPin: pinHistory.find((h) => h.month === cur)!, pinHistory };
}

/* ---------------------------------- goals ---------------------------------- */
export interface GoalProgress {
  current: number;
  ratio: number;
  label: string;
}

/** Goals start over every month: a goal belongs to the one it was set in and, once achieved, to the one it was achieved in. */
export const goalMonth = (g: GymGoal, tz: string): MonthKey => monthOf(dayKey(new Date(g.achievedAt ?? g.createdAt), tz));

/** Progress of a goal, measured only from workouts logged since the goal was created. */
export function goalProgress(g: GymGoal, workouts: GymWorkout[], today: ISODate, weekStartsOn: 0 | 1, tz: string): GoalProgress {
  const since = dayKey(new Date(g.createdAt), tz);
  const ws = workouts.filter((w) => w.date >= since);
  const entries = ws.flatMap((w) => w.exercises.filter((e) => g.exercise && exKey(e.name) === exKey(g.exercise)).map((e) => ({ date: w.date, e })));
  let current = 0;
  let label = "";
  switch (g.kind) {
    case "weekly-workouts": {
      const wk = weekStart(today, weekStartsOn);
      current = ws.filter((w) => weekStart(w.date, weekStartsOn) === wk).length;
      label = `${current} de ${g.target} esta semana`;
      break;
    }
    case "exercise-reps":
      current = Math.max(0, ...entries.flatMap((x) => x.e.sets.map((s) => s.reps)));
      label = `${current} de ${g.target} repeticiones en una serie`;
      break;
    case "exercise-weight":
      // only sets done with correct technique count
      current = Math.max(0, ...entries.filter((x) => x.e.technique >= 3).map((x) => bestWeight(x.e)));
      label = `${current} de ${g.target} kg con buena técnica`;
      break;
    case "technique": {
      const last = entries.slice(-5);
      current = last.length ? Math.round((last.reduce((a, x) => a + x.e.technique, 0) / last.length) * 10) / 10 : 0;
      label = `Técnica media ${current} de ${g.target} (últimas 5 sesiones)`;
      break;
    }
    case "custom":
      current = g.achievedAt ? 1 : 0;
      label = g.achievedAt ? "Cumplido" : "Márcalo cuando lo consigas";
      return { current, ratio: current, label };
  }
  return { current, ratio: g.target > 0 ? Math.min(1, current / g.target) : 0, label };
}
