"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ListMusic, Loader2, Maximize2, Minimize2, Play, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { loadYouTubeApi, YT_ERRORS, YT_HOST, type YTPlayer } from "@/lib/youtube-iframe";
import { bindController, MEDIA_EVENT, announcePlayback, musicClock, useMusic, useMusicSlot } from "@/lib/music/player-store";
import { recordPlay } from "@/lib/music/library";
import { FavoriteButton, ProgressBar, QueueList, TrackArt, Transport, VolumeControl, useCurrentTrack } from "./controls";

/**
 * Persistent Music Studio player, mounted once in the app layout so playback
 * continues while navigating. Uses the official YouTube IFrame Player API.
 * YouTube requires the player to stay visible (≥ 200×200) while it plays, so the
 * video is always on screen while playing; minimizing pauses it.
 */
export function MusicHost() {
  const track = useCurrentTrack();
  const open = useMusic((s) => s.open);
  const minimized = useMusic((s) => s.minimized);
  const loadSeq = useMusic((s) => s.loadSeq);
  const slot = useMusicSlot((s) => s.el);
  const pathname = usePathname();

  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const cardSlot = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const ready = useRef(false);
  const pendingLoad = useRef<{ id: string; autoplay: boolean } | null>(null);
  const recorded = useRef<number>(-1);
  const [inSlot, setInSlot] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);

  /* device-local preferences (queue, volume) */
  useEffect(() => {
    void useMusic.persist.rehydrate();
  }, []);

  /* controller used by the store actions */
  useEffect(() => {
    bindController({
      load: (id, autoplay) => {
        if (!player.current || !ready.current) {
          pendingLoad.current = { id, autoplay };
          return;
        }
        if (autoplay) player.current.loadVideoById(id, 0);
        else player.current.cueVideoById(id, 0);
      },
      play: () => player.current?.playVideo(),
      pause: () => player.current?.pauseVideo(),
      seek: (sec) => player.current?.seekTo(sec, true),
      setVolume: (v, muted) => {
        const p = player.current;
        if (!p || !ready.current) return;
        p.setVolume(v);
        if (muted) p.mute();
        else p.unMute();
      },
    });
    return () => bindController(null);
  }, []);

  /* create the YouTube player lazily, the first time something is played */
  const wantPlayer = loadSeq > 0;
  useEffect(() => {
    if (!wantPlayer || player.current) return;
    let cancelled = false;
    let tick: ReturnType<typeof setInterval> | null = null;
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled || !box.current) return;
        const mount = document.createElement("div");
        box.current.replaceChildren(mount);
        const first = useMusic.getState().queue[useMusic.getState().index];
        player.current = new YT.Player(mount, {
          videoId: first?.videoId,
          host: YT_HOST,
          width: "100%",
          height: "100%",
          playerVars: { rel: 0, playsinline: 1, modestbranding: 1, enablejsapi: 1, autoplay: 1, origin: window.location.origin },
          events: {
            onReady: () => {
              ready.current = true;
              const s = useMusic.getState();
              const p = player.current!;
              p.setVolume(s.volume);
              if (s.muted) p.mute();
              const iframe = box.current?.querySelector("iframe");
              if (iframe) iframe.title = "Reproductor de Music Studio (YouTube)";
              const cur = s.queue[s.index];
              const pend = pendingLoad.current;
              pendingLoad.current = null;
              if (pend && pend.id !== first?.videoId) p.loadVideoById(pend.id, 0);
              else if (cur && s.intent === "play") p.playVideo();
              tick = setInterval(() => {
                const pl = player.current;
                if (!pl || !ready.current) return;
                musicClock.set(pl.getCurrentTime() || 0, pl.getDuration() || 0);
              }, 500);
            },
            onStateChange: (e) => {
              const st = useMusic.getState();
              // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              if (e.data === 1) {
                st._status({ playing: true, loading: false, error: null });
                if (st.intent !== "play") useMusic.setState({ intent: "play" });
                announcePlayback("music");
                const cur = st.queue[st.index];
                if (cur && recorded.current !== st.loadSeq) {
                  recorded.current = st.loadSeq;
                  recordPlay(cur);
                }
              } else if (e.data === 2) {
                st._status({ playing: false, loading: false });
                if (st.intent === "play") useMusic.setState({ intent: "pause" });
              } else if (e.data === 3) {
                st._status({ loading: true });
              } else if (e.data === 0) {
                st._status({ playing: false });
                st.next(true);
              } else if (e.data === 5) {
                st._status({ loading: false, playing: false });
              }
            },
            onError: (e) => {
              const st = useMusic.getState();
              const msg = YT_ERRORS[e.data] ?? "YouTube no pudo reproducir este vídeo.";
              st._status({ error: msg, loading: false, playing: false });
              toast.error(msg, { description: st.queue[st.index]?.title });
              // skip to the next song when there is one
              if (st.index + 1 < st.queue.length) setTimeout(() => useMusic.getState().next(), 1500);
              else useMusic.setState({ intent: "pause" });
            },
          },
        });
      })
      .catch((err: Error) => {
        if (cancelled) return;
        useMusic.getState()._status({ error: err.message, loading: false });
        useMusic.setState({ intent: "pause" });
        toast.error(err.message);
      });
    return () => {
      cancelled = true;
      if (tick) clearInterval(tick);
    };
  }, [wantPlayer]);

  /* load the selected song whenever the user picks one (loadSeq changes) */
  const lastSeq = useRef(0);
  useEffect(() => {
    if (!loadSeq || loadSeq === lastSeq.current) return;
    lastSeq.current = loadSeq;
    const s = useMusic.getState();
    const cur = s.queue[s.index];
    if (!cur) return;
    musicClock.set(0, cur.durationSec || 0);
    const p = player.current;
    if (p && ready.current) p.loadVideoById(cur.videoId, 0);
    else pendingLoad.current = { id: cur.videoId, autoplay: true };
  }, [loadSeq]);

  /* pause music when an ICT Knowledge video starts */
  useEffect(() => {
    const on = (e: Event) => {
      if ((e as CustomEvent).detail !== "music" && useMusic.getState().intent === "play") useMusic.getState().pause();
    };
    window.addEventListener(MEDIA_EVENT, on);
    return () => window.removeEventListener(MEDIA_EVENT, on);
  }, []);

  /* OS media controls (lock screen, headphones keys) */
  useEffect(() => {
    if (!("mediaSession" in navigator) || !track) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.channelTitle,
      artwork: track.thumbnailUrl ? [{ src: track.thumbnailUrl, sizes: "480x360" }] : [],
    });
    const st = () => useMusic.getState();
    const set = (a: MediaSessionAction, h: MediaSessionActionHandler | null) => {
      try {
        navigator.mediaSession.setActionHandler(a, h);
      } catch {
        /* unsupported action */
      }
    };
    set("play", () => st().resume());
    set("pause", () => st().pause());
    set("nexttrack", () => st().next());
    set("previoustrack", () => st().prev(musicClock.get().time));
  }, [track]);

  const visible = open && !minimized && !!track;
  const onMusicPage = pathname === "/app/music";

  /* keep the video frame on top of its target: the page slot if visible, else the mini player */
  useLayoutEffect(() => {
    const f = frame.current;
    if (!f) return;
    if (!visible) {
      f.style.visibility = "hidden";
      f.style.pointerEvents = "none";
      return;
    }
    let raf = 0;
    let lastIn: boolean | null = null;
    const place = () => {
      const target = slot && slot.isConnected ? slot : null;
      let r = target?.getBoundingClientRect();
      const slotVisible = !!r && r.width >= 200 && r.height >= 200 && r.bottom > 40 && r.top < window.innerHeight - 40;
      if (!slotVisible) r = cardSlot.current?.getBoundingClientRect();
      if (slotVisible !== lastIn) {
        lastIn = slotVisible;
        setInSlot(slotVisible);
      }
      if (r && r.width > 0) {
        f.style.transform = `translate(${Math.round(r.left)}px, ${Math.round(r.top)}px)`;
        f.style.width = `${Math.round(r.width)}px`;
        f.style.height = `${Math.round(r.height)}px`;
        f.style.visibility = "visible";
        f.style.pointerEvents = "auto";
      }
      raf = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(raf);
  }, [visible, slot]);

  /* leave room at the bottom of the page for the mini player */
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = document.documentElement;
    const el = card.current;
    if (!el || !visible || inSlot) {
      root.style.setProperty("--music-h", "0px");
      return;
    }
    const ro = new ResizeObserver(() => root.style.setProperty("--music-h", `${el.offsetHeight + 16}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.setProperty("--music-h", "0px");
    };
  }, [visible, inSlot]);

  return (
    <>
      {/* The YouTube iframe: created once, never re-parented (that would reload it). */}
      <div
        ref={frame}
        data-music-frame
        className="fixed top-0 left-0 z-[41] overflow-hidden rounded-2xl bg-black"
        style={{ visibility: "hidden", width: 0, height: 0 }}
      >
        <div ref={box} className="absolute inset-0 [&_iframe]:size-full" />
      </div>

      <AnimatePresence>
        {visible && track && !inSlot && (
          <motion.div
            ref={card}
            key="mini"
            role="region"
            aria-label="Reproductor de música"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className={cn(
              "glass glass-floating fixed z-40 p-2.5 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.85)]",
              "inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] flex gap-3",
              "lg:inset-x-auto lg:right-5 lg:bottom-5 lg:w-[380px] lg:flex-col lg:gap-2.5 lg:p-3",
            )}
          >
            <div ref={cardSlot} className="relative h-[200px] w-[200px] shrink-0 overflow-hidden rounded-2xl bg-black lg:h-[200px] lg:w-[356px]">
              <TrackArt track={track} className="absolute inset-0 border-0 opacity-40" rounded="rounded-2xl" />
            </div>
            {/* phone: compact column next to the 200×200 video */}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-1 lg:hidden">
              <div className="-mr-1 flex justify-end">
                <FavoriteButton track={track} className="size-7" />
                <IconButton label="Ver cola" onClick={() => setQueueOpen(true)}>
                  <ListMusic className="size-3.5" />
                </IconButton>
                <IconButton label="Minimizar (pausa la música)" onClick={() => useMusic.getState().minimize()}>
                  <Minimize2 className="size-3.5" />
                </IconButton>
              </div>
              <div className="min-w-0">
                <Link href="/app/music" className="line-clamp-2 text-[13px] leading-snug font-semibold text-fg">
                  {track.title}
                </Link>
                <p className="truncate text-[11px] text-muted">{track.channelTitle}</p>
              </div>
              <ProgressBar compact />
              <Transport size="sm" extras={false} tight className="justify-start" />
            </div>
            {/* desktop */}
            <div className="hidden min-w-0 flex-col gap-2 lg:flex">
              <div className="flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <Link href="/app/music" className="line-clamp-1 text-[13px] leading-snug font-semibold text-fg hover:underline">
                    {track.title}
                  </Link>
                  <p className="truncate text-[11px] text-muted">{track.channelTitle}</p>
                </div>
                <FavoriteButton track={track} />
                <IconButton label="Ver cola" onClick={() => setQueueOpen(true)} big>
                  <ListMusic className="size-4" />
                </IconButton>
                <IconButton label="Minimizar (pausa la música)" onClick={() => useMusic.getState().minimize()} big>
                  <Minimize2 className="size-4" />
                </IconButton>
              </div>
              <ProgressBar />
              <Transport size="md" />
              <div className="flex items-center justify-between">
                <VolumeControl />
                <MiniStatus />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && minimized && track && !onMusicPage && (
          <motion.div
            key="pill"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="glass glass-floating fixed right-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 !rounded-full py-1.5 pr-1.5 pl-1.5 lg:right-5 lg:bottom-5"
            role="region"
            aria-label="Música en pausa"
          >
            <TrackArt track={track} className="size-8" rounded="rounded-full" />
            <span className="max-w-44 truncate text-xs font-medium">{track.title}</span>
            <button
              type="button"
              onClick={() => useMusic.getState().resume()}
              className="grid size-8 place-items-center rounded-full bg-[rgb(var(--emerald))] text-black"
              aria-label="Continuar reproducción"
            >
              <Play className="size-3.5 translate-x-px fill-current" />
            </button>
            <button type="button" onClick={() => useMusic.getState().restore()} className="grid size-8 place-items-center rounded-full text-muted hover:text-fg" aria-label="Mostrar reproductor">
              <Maximize2 className="size-3.5" />
            </button>
            <button type="button" onClick={() => useMusic.getState().close()} className="grid size-8 place-items-center rounded-full text-muted hover:text-fg" aria-label="Cerrar reproductor">
              <X className="size-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <Dialog open={queueOpen} onOpenChange={setQueueOpen}>
        <DialogContent title="Cola de reproducción" description="Lo que suena a continuación en Music Studio.">
          <QueueList onPicked={() => setQueueOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function IconButton({ label, onClick, children, big }: { label: string; onClick: () => void; children: React.ReactNode; big?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn("grid shrink-0 place-items-center rounded-lg text-muted hover:bg-white/[0.06] hover:text-fg", big ? "size-8" : "size-7")}
      aria-label={label}
      title={label}
    >
      {children}
    </button>
  );
}

function MiniStatus() {
  const loading = useMusic((s) => s.loading);
  const error = useMusic((s) => s.error);
  const close = useMusic((s) => s.close);
  return (
    <div className="flex items-center gap-1">
      {loading && !error && <Loader2 className="size-3.5 animate-spin text-muted" aria-label="Cargando" />}
      {error && (
        <span className="max-w-32 truncate text-[11px] text-danger" role="status">
          {error}
        </span>
      )}
      <button type="button" onClick={close} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white/[0.06] hover:text-fg" aria-label="Cerrar reproductor" title="Cerrar">
        <X className="size-4" />
      </button>
    </div>
  );
}
