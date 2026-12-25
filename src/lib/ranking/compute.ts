import type { GymExerciseEntry, GymWorkout, ISODate, TradingLog } from "@/types/domain";
import { addDays, isTrained, weekStart } from "@/lib/gym/progress";
import { monthOf, type MonthKey } from "@/lib/progress/pins";
import { weekdayOfKey } from "@/lib/time";

/**
 * Figures each person sends to the rankings, taken from what they log. The database turns them into a score
 * (supabase/migrations/0019_rankings.sql), so the formula lives in one place.
 */
export type Board = "lifts" | "cardio" | "consistency" | "level" | "trading";
export type LiftId = "bench" | "incline" | "military" | "squat" | "deadlift" | "legpress";
export interface RankingEntry {
  board: Board;
  period: string;
  detail: Record<string, number>;
}

export const LIFTS: { id: LiftId; label: string }[] = [
  { id: "bench", label: "Press banca" },
  { id: "incline", label: "Press inclinado" },
  { id: "military", label: "Press militar" },
  { id: "squat", label: "Sentadilla con barra" },
  { id: "deadlift", label: "Peso muerto" },
  { id: "legpress", label: "Prensa" },
];

/** Sets with worse technique do not count for the cup: nobody should win by lifting badly. */
export const MIN_TECHNIQUE = 3;
const MAX_KG = 505;
const MAX_LEG_PRESS = 1000;

/** The cup lift an exercise name refers to, or null. Names are free text, so this reads the usual ones. */
export function liftOf(e: Pick<GymExerciseEntry, "name" | "calisthenics">): LiftId | null {
  if (e.calisthenics) return null;
  const n = e.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const inclined = /inclinad|incline/.test(n);
  if (/peso muerto|deadlift/.test(n)) return /ruman|romanian|una pierna|unilateral|mancuerna/.test(n) ? null : "deadlift";
  if (/sentadilla|squat/.test(n)) return /bulgar|pistol|corporal|goblet|hack|smith|multipower|mancuerna|salto|sissy|isometr/.test(n) ? null : "squat";
  if (/prensa|leg press/.test(n)) return /gemelo|pantorrilla/.test(n) ? null : "legpress";
  if (/press militar|military press|overhead press/.test(n)) return inclined || /mancuerna|maquina/.test(n) ? null : "military";
  if (/(press|banca)/.test(n) && inclined) return /maquina/.test(n) ? null : "incline";
  if (/press (de |en )?(banca|pecho)|bench press|^banca/.test(n)) return /declinad|cerrad|maquina|mancuerna/.test(n) ? null : "bench";
  return null;
}

const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

/** Rankings use weeks that start on Monday for everyone. */
export const rankingWeek = (day: ISODate) => weekStart(day, 1);

export function liftsOf(workouts: GymWorkout[], month: MonthKey) {
  const best: Record<LiftId, number> = { bench: 0, incline: 0, military: 0, squat: 0, deadlift: 0, legpress: 0 };
  for (const w of workouts) {
    if (monthOf(w.date) !== month) continue;
    for (const e of w.exercises) {
      const id = liftOf(e);
      if (!id || e.technique < MIN_TECHNIQUE) continue;
      const max = id === "legpress" ? MAX_LEG_PRESS : MAX_KG;
      for (const s of e.sets) if (s.reps >= 1 && s.weightKg && s.weightKg <= max) best[id] = Math.max(best[id], s.weightKg);
    }
  }
  return best;
}

/** One point per minute; moderate counts 1.5 and hard 2. Without minutes, 6 per km. */
export function cardioOf(workouts: GymWorkout[], week: ISODate) {
  const end = addDays(week, 6);
  let minutes = 0;
  let km = 0;
  let sessions = 0;
  let points = 0;
  for (const w of workouts) {
    if (w.date < week || w.date > end) continue;
    for (const { muscle, cardio: c } of w.exercises) {
      if (muscle !== "cardio" || !c || !(c.minutes || c.distanceKm)) continue;
      const m = Math.min(600, c.minutes || (c.distanceKm ?? 0) * 6);
      sessions++;
      minutes += m;
      km += Math.min(300, c.distanceKm ?? 0);
      points += m * (1 + ((c.intensity ?? 1) - 1) / 2);
    }
  }
  return { minutes: Math.min(5040, round(minutes)), km: Math.min(1500, round(km)), sessions: Math.min(60, sessions), points: Math.min(10080, round(points)) };
}

/** Longest run of days without missing any (`next` is the latest day that still continues the run). */
function longestRun(days: ISODate[], next: (d: ISODate) => ISODate) {
  let best = 0;
  let run = 0;
  let expected = "";
  for (const d of [...new Set(days)].sort()) {
    run = d <= expected ? run + 1 : 1;
    best = Math.max(best, run);
    expected = next(d);
  }
  return best;
}

/** Bodyweight work has no kilos: each repetition counts as this many. */
const BODYWEIGHT_KG = 30;

export function consistencyOf(workouts: GymWorkout[], month: MonthKey) {
  const mine = workouts.filter((w) => monthOf(w.date) === month && isTrained(w));
  const strength = mine.map((w) => w.exercises.filter((e) => e.muscle !== "cardio" && e.sets.length)).filter((l) => l.length);
  const all = strength.flat();
  const avg = (f: (l: GymExerciseEntry[]) => number) => (strength.length ? strength.reduce((a, l) => a + f(l), 0) / strength.length : 0);
  return {
    streak: longestRun(mine.map((w) => w.date), (d) => addDays(d, 1)),
    workouts: Math.min(62, mine.length),
    load: Math.min(100_000, Math.round(avg((l) => l.reduce((a, e) => a + e.sets.reduce((b, s) => b + s.reps * (s.weightKg || BODYWEIGHT_KG), 0), 0)))),
    exercises: Math.min(40, round(avg((l) => l.length))),
    technique: all.length ? round(all.reduce((a, e) => a + e.technique, 0) / all.length) : 0,
  };
}

const nextWeekday = (d: ISODate) => {
  const wd = weekdayOfKey(d);
  return addDays(d, wd === 5 ? 3 : wd === 6 ? 2 : 1);
};

export function tradingOf(t: TradingLog, month: MonthKey) {
  const days = t.days.filter((d) => monthOf(d) === month).sort();
  const results = days.map((d) => t.results[d]).filter(Boolean);
  let winStreak = 0;
  let run = 0;
  let wins = 0;
  let losses = 0;
  for (const r of results) {
    if (r.outcome === "tp") {
      wins++;
      winStreak = Math.max(winStreak, ++run);
    } else if (r.outcome === "sl") {
      losses++;
      run = 0;
    }
  }
  return { streak: longestRun(days, nextWeekday), days: days.length, wins, losses, winStreak, profit: round(results.reduce((a, r) => a + (r.profit ?? 0), 0), 2) };
}

/** Everything to send for today: the week and month that are running. */
export function entriesFor(input: { workouts: GymWorkout[]; level: { level: number; xp: number } | null; trading: TradingLog | null; today: ISODate }): RankingEntry[] {
  const { workouts, level, trading, today } = input;
  const month = monthOf(today);
  const week = rankingWeek(today);
  const out: RankingEntry[] = [];
  if (level) {
    const past = workouts.filter((w) => w.date <= today);
    out.push(
      { board: "lifts", period: month, detail: liftsOf(past, month) },
      { board: "cardio", period: week, detail: cardioOf(past, week) },
      { board: "consistency", period: month, detail: consistencyOf(past, month) },
      { board: "level", period: "all", detail: { level: Math.min(500, level.level), xp: level.xp } },
    );
  }
  if (trading) out.push({ board: "trading", period: month, detail: tradingOf({ ...trading, days: trading.days.filter((d) => d <= today) }, month) });
  return out;
}
