/**
 * Ranks of Gym Zone: they come from all the XP ever earned, apart from the level and from the pin of the month. They are
 * never reset. With three or four workouts a week a month gives about 1500 to 2500 XP.
 */
export interface GymRank {
  id: string;
  name: string;
  xp: number;
  /** "r g b" */
  color: string;
}
export const GYM_RANKS: GymRank[] = [
  { id: "aprendiz", name: "Aprendiz", xp: 0, color: "150 162 182" },
  { id: "novato", name: "Novato", xp: 500, color: "78 148 255" },
  { id: "dedicado", name: "Dedicado", xp: 2_000, color: "46 204 142" },
  { id: "especial", name: "Especial", xp: 5_000, color: "164 104 255" },
  { id: "maestro", name: "Maestro", xp: 12_000, color: "255 84 68" },
  { id: "boss", name: "Boss", xp: 25_000, color: "255 190 52" },
];

/** For text: readable over light and dark. */
export const rankInk = (r: GymRank) => `color-mix(in srgb, rgb(${r.color}) 66%, rgb(var(--fg)))`;

export interface RankInfo {
  /** 0-5 */
  index: number;
  rank: GymRank;
  next: GymRank | null;
  left: number;
  /** 0-1 towards the next one */
  pct: number;
}
export function rankInfo(xp: number): RankInfo {
  const index = GYM_RANKS.findLastIndex((r) => xp >= r.xp);
  const i = Math.max(0, index);
  const rank = GYM_RANKS[i];
  const next = GYM_RANKS[i + 1] ?? null;
  return { index: i, rank, next, left: next ? next.xp - xp : 0, pct: next ? (xp - rank.xp) / (next.xp - rank.xp) : 1 };
}
