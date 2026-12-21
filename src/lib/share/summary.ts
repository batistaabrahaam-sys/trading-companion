import type { Book, GymWorkout, ISODate, Recap, TradingSession } from "@/types/domain";
import { isTrained } from "@/lib/gym/progress";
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
}

export interface ShareInput {
  workouts: GymWorkout[];
  recaps: Recap[];
  sessions: TradingSession[];
  books: Book[];
  today: ISODate;
  name: string;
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
  };
}
