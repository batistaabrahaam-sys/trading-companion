import type { Book, GymWorkout, ISODate, PetSettings, Task, TradingLog } from "@/types/domain";
import { addDaysKey } from "@/lib/time";
import { createdDay, isDoneOn, isSuspended, tasksForDay, type WeekStart } from "@/lib/store/task-logic";
import { isTrained } from "@/lib/gym/progress";

/**
 * The mascot's life. Nothing about its state is stored: it is replayed day by day, from the day it was
 * adopted, over what the user really logged, so it is the same on every device and corrects itself.
 *
 * Every day it gets hungry (more with more tasks) and eats what was done: tasks, training, trading days and
 * pages read. Energy is what is left over; muscle comes from training; growth only goes up.
 */
export type PetMood = "happy" | "calm" | "sad" | "sick";
export type PetLevel = "chick" | "thin" | "normal" | "fit" | "strong" | "elite";
export type FoodId = "tasks" | "training" | "trading" | "books";

export interface Food {
  id: FoodId;
  points: number;
  /** most it can give today */
  max: number;
  detail: string;
}
export interface PetDay {
  day: ISODate;
  need: number;
  eaten: number;
  energy: number;
}
export interface PetState {
  /** 0-100 */
  energy: number;
  muscle: number;
  humor: number;
  /** 0-1, from chick to adult */
  growth: number;
  mood: PetMood;
  level: PetLevel;
  today: { need: number; eaten: number; foods: Food[] };
  /** while sick: how much of the cure is done, 0-1 */
  cure: number;
  daysOld: number;
  history: PetDay[];
}

const PER_TASK = 6;
const MAX_TASK_FOOD = 36;
const TRAINING = 18;
const TRADING = 10;
const PER_PAGE = 1.6;
const MAX_BOOK_FOOD = 16;
/** a day never costs more than this, so a well-kept pet survives several days off */
const MAX_LOSS = 16;
const DAYS_AT_ZERO = 3;
const CURE = 40;
const ADULT = 380;
const MAX_DAYS = 730;

export const DEFAULT_PET: PetSettings = { name: "", since: null, orange: false, pages: {} };

export function normalizePet(p: Partial<PetSettings> | undefined | null): PetSettings {
  const date = /^\d{4}-\d{2}-\d{2}$/;
  const pages: PetSettings["pages"] = {};
  for (const k of Object.keys(p?.pages ?? {}).filter((k) => date.test(k)).sort().slice(-MAX_DAYS)) {
    const n = p!.pages![k];
    if (typeof n === "number" && Number.isFinite(n) && n > 0) pages[k] = Math.min(2000, Math.round(n));
  }
  return {
    name: typeof p?.name === "string" ? p.name.slice(0, 20) : "",
    since: typeof p?.since === "string" && date.test(p.since) ? p.since : null,
    orange: p?.orange === true,
    pages,
  };
}

export interface PetInput {
  pet: PetSettings;
  tasks: Task[];
  workouts: GymWorkout[];
  books: Book[];
  trading: TradingLog;
  showTrading: boolean;
  today: ISODate;
  tz: string;
  weekStartsOn: WeekStart;
}

const clamp = (v: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/** Pages of a day: the ones counted while reading or typed by hand, or about one every two minutes of reading. */
export function pagesOn(pet: PetSettings, books: Book[], day: ISODate) {
  const seconds = books.reduce((a, b) => a + (b.readingLog?.[day] ?? 0), 0);
  return Math.max(pet.pages[day] ?? 0, Math.floor(seconds / 120));
}

export function computePet(input: PetInput): PetState | null {
  const { pet, today, tz, weekStartsOn: ws } = input;
  if (!pet.since) return null;
  const oldest = addDaysKey(today, -MAX_DAYS);
  const since = pet.since > today ? today : pet.since < oldest ? oldest : pet.since;
  const trained = new Set(input.workouts.filter(isTrained).map((w) => w.date));
  const traded = new Set(input.showTrading ? input.trading.days : []);
  const tasks = input.tasks.filter((t) => !isSuspended(t));

  const foods = (day: ISODate): { need: number; list: Food[] } => {
    const list = tasksForDay(tasks, day, tz, ws).filter((t) => createdDay(t, tz) <= day || isDoneOn(t, day, ws));
    const done = list.filter((t) => isDoneOn(t, day, ws)).length;
    const pages = pagesOn(input.pet, input.books, day);
    const out: Food[] = [
      { id: "tasks", points: Math.min(MAX_TASK_FOOD, done * PER_TASK), max: Math.min(MAX_TASK_FOOD, list.length * PER_TASK), detail: list.length ? `${done} de ${many(list.length, "tarea", "tareas")}` : "Sin tareas hoy" },
      { id: "training", points: trained.has(day) ? TRAINING : 0, max: TRAINING, detail: trained.has(day) ? "Entrenaste hoy" : "Aún no entrenas hoy" },
      { id: "books", points: Math.min(MAX_BOOK_FOOD, Math.round(pages * PER_PAGE)), max: MAX_BOOK_FOOD, detail: pages ? many(pages, "página leída", "páginas leídas") : "Sin páginas hoy" },
    ];
    if (input.showTrading) out.splice(2, 0, { id: "trading", points: traded.has(day) ? TRADING : 0, max: TRADING, detail: traded.has(day) ? "Marcaste el día" : "Sin marcar hoy" });
    return { need: 5 + Math.round(Math.min(18, list.length * 2.6)), list: out };
  };
  const sum = (l: Food[]) => l.reduce((a, f) => a + f.points, 0);

  let energy = 60;
  let muscle = 12;
  let grown = 0;
  let zero = 0;
  let sick = false;
  let cure = 0;
  let days = 0;
  const history: PetDay[] = [];
  const train = (day: ISODate) => clamp(muscle + (trained.has(day) ? 7 : 0));

  for (let d = since; d < today; d = addDaysKey(d, 1)) {
    const f = foods(d);
    const eaten = sum(f.list);
    days++;
    if (sick) {
      // care has to keep coming: a day without food starts the cure again
      cure = eaten >= 6 ? cure + eaten : 0;
      muscle = clamp(muscle - 4);
      if (cure >= CURE) {
        sick = false;
        cure = 0;
        energy = 35;
        zero = 0;
      }
    } else {
      energy = clamp(energy + Math.max(-MAX_LOSS, eaten - f.need));
      muscle = clamp(train(d) - 1.1 - (energy < 25 ? 3.5 : 0));
      grown += Math.min(30, eaten);
      zero = energy <= 0 ? zero + 1 : 0;
      if (zero >= DAYS_AT_ZERO) sick = true;
    }
    history.push({ day: d, need: f.need, eaten, energy: sick ? 0 : energy });
  }

  // today is still open: food counts at once, hunger is charged when the day ends
  const t = foods(today);
  const eaten = sum(t.list);
  if (sick && cure + eaten >= CURE) {
    sick = false;
    energy = 35;
  } else if (!sick) energy = clamp(energy + eaten);
  if (!sick) {
    muscle = train(today);
    grown += Math.min(30, eaten);
  }
  const shown = sick ? 0 : energy;
  history.push({ day: today, need: t.need, eaten, energy: shown });

  const week = history.slice(-7);
  const fed = week.reduce((a, d) => a + Math.min(1, d.eaten / d.need), 0) / week.length;
  const humor = sick ? 0 : clamp(energy * 0.65 + fed * 35);
  const growth = Math.min(1, grown / ADULT);
  const level: PetLevel = growth < 0.25 ? "chick" : energy < 20 && muscle < 45 ? "thin" : muscle >= 80 ? "elite" : muscle >= 52 ? "strong" : muscle >= 28 ? "fit" : "normal";
  return {
    energy: Math.round(shown),
    muscle: Math.round(muscle),
    humor: Math.round(humor),
    growth,
    mood: sick ? "sick" : humor >= 62 ? "happy" : humor >= 34 ? "calm" : "sad",
    level,
    today: { need: t.need, eaten, foods: t.list },
    cure: sick ? Math.min(1, (cure + eaten) / CURE) : 0,
    daysOld: days,
    history: history.slice(-14),
  };
}
