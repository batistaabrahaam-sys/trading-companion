import type { MusicTrack } from "@/types/domain";

/** Pure queue logic for the Music Studio player (unit-tested, no React). */
export type Repeat = "off" | "all" | "one";

export interface QueueState {
  queue: MusicTrack[];
  /** index of the current track in queue; -1 = nothing loaded */
  index: number;
}

const sameList = (a: MusicTrack[], b: MusicTrack[]) => a.length === b.length && a.every((t, i) => t.videoId === b[i].videoId);

/** Play `track`. With a context list (search results, a playlist…) the queue becomes that list. */
export function playIn(s: QueueState, track: MusicTrack, context?: MusicTrack[]): QueueState {
  if (context?.length) {
    const list = dedupe(context.some((t) => t.videoId === track.videoId) ? context : [track, ...context]);
    return { queue: list, index: Math.max(0, list.findIndex((t) => t.videoId === track.videoId)) };
  }
  const at = s.queue.findIndex((t) => t.videoId === track.videoId);
  if (at >= 0) return { ...s, index: at };
  const insert = s.index + 1;
  const queue = [...s.queue.slice(0, insert), track, ...s.queue.slice(insert)];
  return { queue, index: insert };
}

/** Add to the end of the queue (no duplicates). */
export function enqueue(s: QueueState, track: MusicTrack): QueueState {
  if (s.queue.some((t) => t.videoId === track.videoId)) return s;
  return { queue: [...s.queue, track], index: s.index < 0 ? 0 : s.index };
}

/** Put right after the current track (moves it if already queued). */
export function playNext(s: QueueState, track: MusicTrack): QueueState {
  const cur = s.queue[s.index];
  if (cur?.videoId === track.videoId) return s;
  const rest = s.queue.filter((t) => t.videoId !== track.videoId);
  const ci = cur ? rest.findIndex((t) => t.videoId === cur.videoId) : -1;
  const queue = [...rest.slice(0, ci + 1), track, ...rest.slice(ci + 1)];
  return { queue, index: ci < 0 ? 0 : ci };
}

export function removeAt(s: QueueState, i: number): QueueState {
  if (i < 0 || i >= s.queue.length) return s;
  const queue = s.queue.filter((_, k) => k !== i);
  let index = s.index;
  if (i < s.index) index -= 1;
  else if (i === s.index) index = Math.min(s.index, queue.length - 1);
  return { queue, index: queue.length ? index : -1 };
}

export function move(s: QueueState, from: number, to: number): QueueState {
  if (from === to || from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length) return s;
  const queue = [...s.queue];
  const [t] = queue.splice(from, 1);
  queue.splice(to, 0, t);
  const cur = s.queue[s.index];
  return { queue, index: cur ? queue.findIndex((x) => x.videoId === cur.videoId) : s.index };
}

/** Index after the current one, or null when playback should stop. */
export function nextIndex(s: QueueState, repeat: Repeat, auto: boolean): number | null {
  if (!s.queue.length) return null;
  if (auto && repeat === "one") return s.index;
  if (s.index + 1 < s.queue.length) return s.index + 1;
  return repeat === "all" || (!auto && repeat !== "off") ? 0 : null;
}

export function prevIndex(s: QueueState): number | null {
  if (!s.queue.length) return null;
  return s.index > 0 ? s.index - 1 : null;
}

/** Fisher–Yates on everything after the current track. */
export function shuffleUpcoming(s: QueueState, rand: () => number = Math.random): QueueState {
  const head = s.queue.slice(0, s.index + 1);
  const tail = s.queue.slice(s.index + 1);
  for (let i = tail.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [tail[i], tail[j]] = [tail[j], tail[i]];
  }
  const queue = [...head, ...tail];
  return sameList(queue, s.queue) ? s : { ...s, queue };
}

export function dedupe(list: MusicTrack[]): MusicTrack[] {
  const seen = new Set<string>();
  return list.filter((t) => (seen.has(t.videoId) ? false : (seen.add(t.videoId), true)));
}

/** Only the fields we store, so API extras never leak into the library. */
export const toTrack = (t: MusicTrack): MusicTrack => ({
  videoId: t.videoId,
  title: t.title,
  channelTitle: t.channelTitle,
  thumbnailUrl: t.thumbnailUrl,
  durationSec: t.durationSec,
});
