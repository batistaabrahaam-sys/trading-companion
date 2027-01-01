import type { ISODate, SessionFeeling, SessionLogEntry, TradingSession } from "@/types/domain";

/**
 * Sessions the user marked as done, with how they felt. Kept in each session, by market day, next to
 * its checklist. The state of mind is the average of the sessions that have a feeling.
 */
export const FEELINGS: { id: SessionFeeling; label: string; score: number; color: string }[] = [
  { id: "confident", label: "Confiado", score: 100, color: "var(--emerald)" },
  { id: "doubt", label: "Falta de confianza", score: 50, color: "var(--cyan)" },
  { id: "over", label: "Exceso de confianza", score: 50, color: "var(--orange)" },
  { id: "fear", label: "Miedo", score: 0, color: "var(--danger)" },
];

const EMPTY: SessionLogEntry = { done: false, feeling: null };
export const entryOf = (s: TradingSession, day: ISODate): SessionLogEntry => s.log?.[day] ?? EMPTY;

/** Rules of the checklist kept that day; the ones removed from the session since then do not count. */
export const rulesKept = (s: TradingSession, day: ISODate) => (s.checklistDone[day] ?? []).filter((id) => s.checklist.some((c) => c.id === id)).length;

export interface DoneSession {
  session: TradingSession;
  day: ISODate;
  feeling: SessionFeeling | null;
}

/** Every session marked as done, newest first. */
export function doneSessions(sessions: TradingSession[]): DoneSession[] {
  return sessions
    .flatMap((session) => Object.entries(session.log ?? {}).flatMap(([day, e]) => (e.done ? [{ session, day, feeling: e.feeling }] : [])))
    .sort((a, b) => b.day.localeCompare(a.day) || b.session.start.localeCompare(a.session.start));
}

export interface Mental {
  /** 0-100 */
  value: number;
  label: string;
  /** sessions with a feeling */
  count: number;
}

export function mentalState(list: DoneSession[]): Mental | null {
  const scores = list.flatMap((x) => FEELINGS.find((f) => f.id === x.feeling)?.score ?? []);
  if (!scores.length) return null;
  const value = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
  return { value, label: value >= 70 ? "Buen estado mental" : value >= 40 ? "Estado mental regular" : "Mal estado mental", count: scores.length };
}
