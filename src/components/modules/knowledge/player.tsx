"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from "react";
import { Loader2 } from "lucide-react";
import { loadYouTubeApi as loadApi, YT_ERRORS as ERRORS, YT_HOST, type YTPlayer } from "@/lib/youtube-iframe";
import { announcePlayback, MEDIA_EVENT } from "@/lib/music/player-store";

/* ----------------------- shared playback clock ------------------------ */
/** Current time / state of the player, readable by any panel without re-rendering the page. */
export function createClock() {
  let snap = { time: 0, playing: false, duration: 0, rate: 1 };
  const ls = new Set<() => void>();
  return {
    get: () => snap,
    set(p: Partial<typeof snap>) {
      const next = { ...snap, ...p };
      if (next.time === snap.time && next.playing === snap.playing && next.duration === snap.duration && next.rate === snap.rate) return;
      snap = next;
      ls.forEach((l) => l());
    },
    subscribe(cb: () => void) {
      ls.add(cb);
      return () => ls.delete(cb);
    },
  };
}
export type Clock = ReturnType<typeof createClock>;
const zero = { time: 0, playing: false, duration: 0, rate: 1 };
export function useClock(clock: Clock) {
  return useSyncExternalStore(clock.subscribe, clock.get, () => zero);
}

export interface PlayerHandle {
  seek: (sec: number, play?: boolean) => void;
  time: () => number;
  setRate: (r: number) => void;
  play: () => void;
  pause: () => void;
}

export const YouTubePlayer = forwardRef<
  PlayerHandle,
  {
    videoId: string;
    start?: number;
    clock: Clock;
    onPause?: () => void;
    onEnded?: () => void;
    title: string;
  }
>(function YouTubePlayer({ videoId, start = 0, clock, onPause, onEnded, title }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const ready = useRef(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const cbs = useRef({ onPause, onEnded });
  useEffect(() => {
    cbs.current = { onPause, onEnded };
  });

  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent).detail !== "knowledge" && player.current && ready.current && player.current.getPlayerState() === 1) player.current.pauseVideo();
    };
    window.addEventListener(MEDIA_EVENT, on);
    return () => window.removeEventListener(MEDIA_EVENT, on);
  }, []);

  useImperativeHandle(ref, () => ({
    seek: (sec, play = true) => {
      const p = player.current;
      if (!p || !ready.current) return;
      p.seekTo(Math.max(0, sec), true);
      if (play) p.playVideo();
      clock.set({ time: sec });
    },
    time: () => (player.current && ready.current ? player.current.getCurrentTime() : clock.get().time),
    setRate: (r) => player.current?.setPlaybackRate(r),
    play: () => player.current?.playVideo(),
    pause: () => player.current?.pauseVideo(),
  }));

  useEffect(() => {
    let cancelled = false;
    let tick: ReturnType<typeof setInterval> | null = null;
    const startAt = Math.floor(start);
    loadApi()
      .then((YT) => {
        if (cancelled || !box.current) return;
        const mount = document.createElement("div");
        box.current.replaceChildren(mount);
        player.current = new YT.Player(mount, {
          videoId,
          host: YT_HOST,
          width: "100%",
          height: "100%",
          playerVars: {
            rel: 0,
            playsinline: 1,
            modestbranding: 1,
            start: startAt,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              ready.current = true;
              setLoading(false);
              const p = player.current!;
              clock.set({
                time: startAt,
                duration: p.getDuration() || 0,
                rate: p.getPlaybackRate() || 1,
              });
              const iframe = box.current?.querySelector("iframe");
              if (iframe) iframe.title = `Reproductor de YouTube: ${title}`;
              tick = setInterval(() => {
                const pl = player.current;
                if (!pl || !ready.current) return;
                clock.set({
                  time: pl.getCurrentTime() || 0,
                  duration: pl.getDuration() || clock.get().duration,
                });
              }, 500);
            },
            onStateChange: (e) => {
              // 1 playing, 2 paused, 0 ended
              clock.set({
                playing: e.data === 1,
                time: player.current?.getCurrentTime() ?? clock.get().time,
              });
              // one player at a time: pause Music Studio when this video starts
              if (e.data === 1) announcePlayback("knowledge");
              if (e.data === 2) cbs.current.onPause?.();
              if (e.data === 0) cbs.current.onEnded?.();
            },
            onPlaybackRateChange: (e) => clock.set({ rate: e.data }),
            onError: (e) => {
              setLoading(false);
              setError(ERRORS[e.data] ?? "YouTube no pudo reproducir el vídeo.");
            },
          },
        });
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setLoading(false);
          setError(e.message);
        }
      });
    return () => {
      cancelled = true;
      if (tick) clearInterval(tick);
      ready.current = false;
      try {
        player.current?.destroy();
      } catch {
        /* already gone */
      }
      player.current = null;
    };
    // start is only the initial position: do not recreate the player when progress is saved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, clock]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/8 bg-black shadow-[0_30px_80px_-30px_rgb(0_0_0/0.8)]">
      <div ref={box} className="absolute inset-0 [&_iframe]:size-full" />
      {loading && (
        <div className="absolute inset-0 grid place-items-center text-muted">
          <Loader2 className="size-6 animate-spin" aria-label="Cargando reproductor" />
        </div>
      )}
      {error && (
        <div role="alert" className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-sm text-muted">
          <p>
            {error}{" "}
            <a className="text-accent hover:underline" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer">
              Abrir en YouTube
            </a>
          </p>
        </div>
      )}
    </div>
  );
});
