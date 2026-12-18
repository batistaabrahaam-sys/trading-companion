"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { MusicTrack } from "@/types/domain";
import * as Q from "./queue";

/**
 * Music Studio player state. The YouTube player itself lives in <MusicHost/>
 * (mounted once in the app layout), so playback survives navigation.
 * Persisted on this device: queue, position in the queue, volume, repeat.
 */

export interface PlayerController {
  load(videoId: string, autoplay: boolean): void;
  play(): void;
  pause(): void;
  seek(sec: number): void;
  setVolume(v: number, muted: boolean): void;
}

let controller: PlayerController | null = null;
export const bindController = (c: PlayerController | null) => {
  controller = c;
};

interface MusicState extends Q.QueueState {
  repeat: Q.Repeat;
  volume: number;
  muted: boolean;
  /** mini player visible */
  open: boolean;
  /** collapsed to a pill (playback paused: YouTube requires a visible player) */
  minimized: boolean;
  /** wants to play (user intent); the real state is in `playing` */
  intent: "play" | "pause";
  playing: boolean;
  loading: boolean;
  error: string | null;
  /** increments on each explicit load request, so the same track can be restarted */
  loadSeq: number;

  play(track: MusicTrack, context?: MusicTrack[]): void;
  enqueue(track: MusicTrack): void;
  playNext(track: MusicTrack): void;
  removeAt(i: number): void;
  move(from: number, to: number): void;
  jump(i: number): void;
  clearQueue(): void;
  shuffle(): void;
  next(auto?: boolean): void;
  prev(currentTime: number): void;
  toggle(): void;
  resume(): void;
  pause(): void;
  seek(sec: number): void;
  setVolume(v: number): void;
  toggleMute(): void;
  cycleRepeat(): void;
  minimize(): void;
  restore(): void;
  close(): void;
  _status(p: Partial<Pick<MusicState, "playing" | "loading" | "error">>): void;
}

const qs = (s: Q.QueueState): Q.QueueState => ({ queue: s.queue, index: s.index });

export const useMusic = create<MusicState>()(
  persist(
    (set, get) => {
      const start = (next: Q.QueueState) =>
        set((s) => ({ ...next, open: true, minimized: false, intent: "play", error: null, loading: true, loadSeq: s.loadSeq + 1 }));
      return {
        queue: [],
        index: -1,
        repeat: "off",
        volume: 80,
        muted: false,
        open: false,
        minimized: false,
        intent: "pause",
        playing: false,
        loading: false,
        error: null,
        loadSeq: 0,

        play: (track, context) => start(Q.playIn(qs(get()), Q.toTrack(track), context?.map(Q.toTrack))),
        enqueue: (track) => {
          const s = get();
          const next = Q.enqueue(qs(s), Q.toTrack(track));
          if (s.index < 0) start(next);
          else set(next);
        },
        playNext: (track) => {
          const s = get();
          const next = Q.playNext(qs(s), Q.toTrack(track));
          if (s.index < 0) start(next);
          else set(next);
        },
        removeAt: (i) => {
          const s = get();
          const wasCurrent = i === s.index;
          const next = Q.removeAt(qs(s), i);
          if (next.index < 0) {
            controller?.pause();
            set({ ...next, open: false, intent: "pause", playing: false });
          } else if (wasCurrent) start(next);
          else set(next);
        },
        move: (from, to) => set(Q.move(qs(get()), from, to)),
        jump: (i) => {
          const s = get();
          if (i >= 0 && i < s.queue.length) start({ ...qs(s), index: i });
        },
        clearQueue: () => {
          const s = get();
          const cur = s.queue[s.index];
          set(cur ? { queue: [cur], index: 0 } : { queue: [], index: -1 });
        },
        shuffle: () => set(Q.shuffleUpcoming(qs(get()))),
        next: (auto = false) => {
          const s = get();
          const i = Q.nextIndex(qs(s), s.repeat, auto);
          if (i == null) {
            set({ intent: "pause", playing: false });
            controller?.pause();
            return;
          }
          if (i === s.index) {
            controller?.seek(0);
            controller?.play();
            set({ intent: "play" });
            return;
          }
          start({ ...qs(s), index: i });
        },
        prev: (currentTime) => {
          const s = get();
          const i = Q.prevIndex(qs(s));
          // like any music player: restart the song unless we are in its first seconds
          if (currentTime > 3 || i == null) {
            controller?.seek(0);
            return;
          }
          start({ ...qs(s), index: i });
        },
        toggle: () => (get().intent === "play" ? get().pause() : get().resume()),
        resume: () => {
          const s = get();
          if (s.index < 0) return;
          set({ intent: "play", open: true, minimized: false });
          controller?.play();
        },
        pause: () => {
          set({ intent: "pause" });
          controller?.pause();
        },
        seek: (sec) => controller?.seek(Math.max(0, sec)),
        setVolume: (v) => {
          const volume = Math.max(0, Math.min(100, Math.round(v)));
          set({ volume, muted: volume === 0 });
          controller?.setVolume(volume, volume === 0);
        },
        toggleMute: () => {
          const s = get();
          const muted = !s.muted;
          const volume = !muted && s.volume === 0 ? 50 : s.volume;
          set({ muted, volume });
          controller?.setVolume(volume, muted);
        },
        cycleRepeat: () => set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" })),
        minimize: () => {
          controller?.pause();
          set({ minimized: true, intent: "pause" });
        },
        restore: () => set({ minimized: false }),
        close: () => {
          controller?.pause();
          set({ open: false, minimized: false, intent: "pause" });
        },
        _status: (p) => set(p),
      };
    },
    {
      name: "tc-music-player",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => ({ queue: s.queue, index: s.index, repeat: s.repeat, volume: s.volume, muted: s.muted }),
    },
  ),
);

/* Current time / duration: updated twice a second without re-rendering the whole store. */
let snap = { time: 0, duration: 0 };
const ls = new Set<() => void>();
export const musicClock = {
  get: () => snap,
  set(time: number, duration: number) {
    if (Math.abs(time - snap.time) < 0.05 && duration === snap.duration) return;
    snap = { time, duration };
    ls.forEach((l) => l());
  },
  subscribe(cb: () => void) {
    ls.add(cb);
    return () => ls.delete(cb);
  },
};

/* The Music Studio page can host the video in its "Now playing" panel: it registers a slot element. */
export const useMusicSlot = create<{ el: HTMLElement | null; set: (el: HTMLElement | null) => void }>()((set) => ({
  el: null,
  set: (el) => set({ el }),
}));

/** Lets other players (ICT Knowledge) and the music player pause each other. */
export const MEDIA_EVENT = "tc:media-play";
export const announcePlayback = (source: "music" | "knowledge") => window.dispatchEvent(new CustomEvent(MEDIA_EVENT, { detail: source }));
