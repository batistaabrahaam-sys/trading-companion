import type { GymExerciseEntry, GymGoal, GymWorkout, ISODate, MuscleGroup } from "@/types/domain";
import { MUSCLES } from "./catalog";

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
} as const;
const MAX_COUNTED_WORKOUTS_PER_DAY = 2;
const MAX_COUNTED_EXERCISES = 12;

export interface XpEvent {
  date: ISODate;
  label: string;
  xp: number;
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
  lastWorkout: GymWorkout | null;
  thisWeek: number;
  weekly: { week: ISODate; workouts: number }[];
  muscles: MuscleStat[];
  exerciseHistory: Map<string, { name: string; muscle: MuscleGroup; sessions: ExerciseSession[] }>;
  achievements: AchievementState[];
  rank: RankState;
}

const SET_LEVELS = [0, 10, 25, 50, 90, 140, 200, 280, 380, 500];

export function computeStats(workoutsIn: GymWorkout[], goals: GymGoal[], today: ISODate, weekStartsOn: 0 | 1 = 1): GymStats {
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
    withNotes = 0;
  const allEntries: { date: ISODate; e: GymExerciseEntry }[] = [];

  for (const w of workouts) {
    const n = (perDay.get(w.date) ?? 0) + 1;
    perDay.set(w.date, n);
    if (n <= MAX_COUNTED_WORKOUTS_PER_DAY) events.push({ date: w.date, label: "Entrenamiento completado", xp: XP.workout });
    const wk = weekStart(w.date, weekStartsOn);
    weekCount.set(wk, (weekCount.get(wk) ?? 0) + 1);
    if (w.notes.trim()) withNotes++;
    w.exercises.forEach((e, i) => {
      if (!e.sets.length) return;
      exercises++;
      sets += e.sets.length;
      reps += totalReps(e);
      techSum += e.technique;
      techN++;
      if (e.technique === 5) perfect++;
      if (e.calisthenics) calis++;
      allEntries.push({ date: w.date, e });
      if (i < MAX_COUNTED_EXERCISES) {
        events.push({ date: w.date, label: `Ejercicio registrado: ${e.name}`, xp: XP.exercise });
        if (e.technique >= 4) events.push({ date: w.date, label: `Técnica cuidada: ${e.name}`, xp: XP.technique });
      }
      const k = exKey(e.name);
      const score = entryScore(e);
      const prev = best.get(k);
      // gradual progress only counts with correct technique (3+)
      if (prev != null && score > prev && e.technique >= 3) {
        improvements++;
        events.push({ date: w.date, label: `Progreso personal: ${e.name}`, xp: XP.progress });
      }
      if (prev == null || score > prev) best.set(k, score);
      const h = history.get(k) ?? { name: e.name.trim(), muscle: e.muscle, sessions: [] };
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
      events.push({ date: addDays(wk, 6) > today ? today : addDays(wk, 6), label: "Semana constante (2+ entrenamientos)", xp: XP.consistentWeek });
      if (c >= 3) events.push({ date: addDays(wk, 6) > today ? today : addDays(wk, 6), label: "Semana sólida (3+ entrenamientos)", xp: XP.strongWeek });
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
  for (const g of goals) if (g.achievedAt) events.push({ date: g.achievedAt.slice(0, 10), label: `Objetivo cumplido: ${g.title}`, xp: XP.goal });

  // muscles
  const recentFrom = addDays(today, -13);
  const weeks8 = Array.from({ length: 8 }, (_, i) => addDays(curWeek, -7 * (7 - i)));
  const muscles: MuscleStat[] = MUSCLES.map(({ id, label }) => {
    const ws = workouts.filter((w) => w.exercises.some((e) => e.muscle === id && e.sets.length));
    const entries = allEntries.filter((x) => x.e.muscle === id);
    const totalSets = entries.reduce((a, x) => a + x.e.sets.length, 0);
    const exMap = new Map<string, { name: string; count: number }>();
    for (const x of entries) {
      const k = exKey(x.e.name);
      const v = exMap.get(k) ?? { name: x.e.name.trim(), count: 0 };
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
  };

  const achievements = ACHIEVEMENTS.map((a) => ({ ...a, unlocked: a.test(partial) }));
  for (const a of achievements) if (a.unlocked) events.push({ date: today, label: `Logro: ${a.title}`, xp: a.xp });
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
    rank: rankFor({ ...partial, xp }),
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
  { id: "journal-10", title: "Diario de entreno", description: "10 entrenamientos con notas.", xp: 40, icon: "book", test: (s) => s.withNotes >= 10 },
];

/* ---------------------------------- ranks ---------------------------------- */
export type RankId = "bronze" | "silver" | "gold" | "diamond" | "elite";
export interface Challenge {
  label: string;
  current: number;
  target: number;
  /** display format */
  unit?: string;
}
export interface Rank {
  id: RankId;
  name: string;
  xp: number;
  /** RGB triplet */
  color: string;
  challenges: (s: Partial_ & { xp: number }) => Challenge[];
}

export const RANKS: Rank[] = [
  { id: "bronze", name: "Bronce", xp: 0, color: "214 140 82", challenges: () => [] },
  {
    id: "silver",
    name: "Plata",
    xp: 600,
    color: "190 200 214",
    challenges: (s) => [
      { label: "Entrenamientos completados", current: s.workouts, target: 8 },
      { label: "Semanas constantes", current: s.consistentWeeks, target: 2 },
    ],
  },
  {
    id: "gold",
    name: "Oro",
    xp: 2000,
    color: "246 196 70",
    challenges: (s) => [
      { label: "Semanas constantes seguidas", current: s.bestWeekStreak, target: 4 },
      { label: "Grupos musculares entrenados", current: s.musclesTrained, target: 5 },
      { label: "Mejoras personales con buena técnica", current: s.improvements, target: 5 },
    ],
  },
  {
    id: "diamond",
    name: "Diamante",
    xp: 5000,
    color: "92 214 255",
    challenges: (s) => [
      { label: "Semanas constantes seguidas", current: s.bestWeekStreak, target: 8 },
      { label: "Grupos musculares entrenados", current: s.musclesTrained, target: 7 },
      { label: "Objetivos cumplidos", current: s.goalsAchieved, target: 2 },
      { label: "Técnica media reciente", current: Math.round((s.techniqueRecent ?? 0) * 10) / 10, target: 3.5, unit: "/5" },
    ],
  },
  {
    id: "elite",
    name: "Élite",
    xp: 10000,
    color: "186 150 255",
    challenges: (s) => [
      { label: "Semanas constantes seguidas", current: s.bestWeekStreak, target: 16 },
      { label: "Mejoras personales con buena técnica", current: s.improvements, target: 30 },
      { label: "Objetivos cumplidos", current: s.goalsAchieved, target: 5 },
      { label: "Técnica media reciente", current: Math.round((s.techniqueRecent ?? 0) * 10) / 10, target: 4, unit: "/5" },
    ],
  },
];

export interface RankState {
  current: Rank;
  next: Rank | null;
  /** XP progress toward the next rank (0-1) */
  xpPct: number;
  nextChallenges: (Challenge & { done: boolean })[];
}

export const challengeDone = (c: Challenge) => c.current >= c.target;

export function rankFor(s: Partial_ & { xp: number }): RankState {
  let idx = 0;
  for (let i = 1; i < RANKS.length; i++) {
    const r = RANKS[i];
    if (s.xp >= r.xp && r.challenges(s).every(challengeDone)) idx = i;
    else break;
  }
  const current = RANKS[idx];
  const next = RANKS[idx + 1] ?? null;
  return {
    current,
    next,
    xpPct: next ? Math.min(1, Math.max(0, (s.xp - current.xp) / (next.xp - current.xp))) : 1,
    nextChallenges: next ? next.challenges(s).map((c) => ({ ...c, done: challengeDone(c) })) : [],
  };
}

/* ---------------------------------- goals ---------------------------------- */
export interface GoalProgress {
  current: number;
  ratio: number;
  label: string;
}

/** Progress of a goal, measured only from workouts logged since the goal was created. */
export function goalProgress(g: GymGoal, workouts: GymWorkout[], today: ISODate, weekStartsOn: 0 | 1 = 1): GoalProgress {
  const since = g.createdAt.slice(0, 10);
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
