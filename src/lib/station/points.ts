import type { BoardItem, ISODate, StationBoard, StationFolder } from "@/types/domain";
import { addDaysKey } from "@/lib/time";
import { decodePts, lengthOf, padLines } from "./model";

/**
 * Station points, 0 to 100. They come only from what is there now, so they go up and down on their own:
 *  - Contenido (50): how much there is, by volume. Each new thing is worth a little less than the one before.
 *  - Orden (20): boards and folders with real content inside. Empty ones are worth nothing.
 *  - Constancia (30): days of the last 14 with something new written or drawn.
 * Empty notes, repeated text and the same link twice do not count.
 */
export interface StationPoints {
  total: number;
  content: number;
  order: number;
  habit: number;
  /** days of the last 14 with work */
  days: number;
  /** boards with real content */
  boards: number;
  folders: number;
}

export const MAX = { content: 50, order: 20, habit: 30 } as const;
const FULL_UNITS = 150;
const REAL_BOARD = 3;
const WINDOW = 14;

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/(.)\1{2,}/gu, "$1") // "aaaaaa" is one letter
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** A paragraph is worth as much as a note with the same text. */
const written = (text: string, seen: Set<string>) => {
  const words = [...new Set(plain(text).split(" "))].join(" ");
  if (words.length < 6 || seen.has(`t:${words}`)) return 0;
  seen.add(`t:${words}`);
  return Math.min(8, words.length / 150);
};

/** How much an item is worth: a note of 150 letters is 1. */
function units(i: BoardItem, seen: Set<string>): number {
  const once = (key: string, value: number) => {
    if (seen.has(key)) return 0;
    seen.add(key);
    return value;
  };
  switch (i.t) {
    case "note":
    case "text":
      return written(i.text, seen);
    case "pen":
      return Math.min(2, lengthOf(decodePts(i.d)) / 1500);
    case "image":
      return once(`i:${i.img}`, 1.5);
    case "video":
      return once(`v:${i.yt}`, 1.5);
    case "link":
      return once(`l:${i.url}`, 0.7);
    case "shape":
      return 0.1;
    case "mark":
      return 0.05;
  }
}

export function stationPoints(boards: StationBoard[], folders: StationFolder[], today: ISODate): StationPoints {
  const seen = new Set<string>();
  const byDay = new Map<ISODate, number>();
  const from = addDaysKey(today, -(WINDOW - 1));
  const live = new Set(folders.map((f) => f.id));
  const used = new Set<string>();
  let all = 0;
  let real = 0;
  // oldest first: of two copies, the older one is the one that counts
  for (const b of [...boards].sort((a, c) => a.createdAt.localeCompare(c.createdAt))) {
    let sum = 0;
    for (const i of b.items) {
      const u = units(i, seen);
      sum += u;
      if (u && i.at >= from && i.at <= today) byDay.set(i.at, (byDay.get(i.at) ?? 0) + u);
    }
    if (b.pad) {
      const lines = padLines(b.pad.text).reduce((a, l) => a + written(l.text, seen), 0);
      sum += Math.min(40, lines);
      // a day counts for the letters it added, and only while there is real text
      if (lines) for (const [day, [start, end]] of Object.entries(b.pad.days)) if (day >= from && day <= today && end > start) byDay.set(day, (byDay.get(day) ?? 0) + Math.min(lines, (end - start) / 150));
    }
    all += sum;
    if (sum >= REAL_BOARD) {
      real++;
      if (b.folderId && live.has(b.folderId)) used.add(b.folderId);
    }
  }
  const days = [...byDay.values()].filter((u) => u >= 0.5).length;
  const content = MAX.content * Math.min(1, all / FULL_UNITS) ** 0.6;
  const order = Math.min(5, real) * 2 + Math.min(5, used.size) * 2;
  const habit = Math.min(10, days) * 3;
  return { total: Math.min(100, Math.round(content + order + habit)), content: Math.round(content), order, habit, days, boards: real, folders: used.size };
}

/**
 * Days between two dates with something new: 75 letters, or a picture, link, video or drawing. It is what the events of
 * Station count; the database counts it the same way (admin_int.station_count, migration 0027).
 */
export function stationDays(boards: StationBoard[], from: ISODate, to: ISODate): number {
  const byDay = new Map<ISODate, number>();
  const add = (day: ISODate, letters: number) => day >= from && day <= to && byDay.set(day, (byDay.get(day) ?? 0) + letters);
  for (const b of boards) {
    for (const i of b.items) {
      if (i.t === "note" || i.t === "text") add(i.at, [...i.text.replace(/\s+/g, " ").trim()].length);
      else if (i.t === "image" || i.t === "video" || i.t === "link" || (i.t === "pen" && i.d.length >= 120)) add(i.at, 75);
    }
    for (const [day, [start, end]] of Object.entries(b.pad?.days ?? {})) add(day, Math.max(0, end - start));
  }
  return [...byDay.values()].filter((n) => n >= 75).length;
}
