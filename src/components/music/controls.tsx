"use client";

import { useState, useSyncExternalStore } from "react";
import { Heart, ListMusic, Music2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume1, Volume2, VolumeX, X, ChevronUp, ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";
import { useAppStore } from "@/lib/store";
import { musicClock, useMusic } from "@/lib/music/player-store";
import { favoriteId, toggleFavorite } from "@/lib/music/library";
import { fmtTime } from "@/lib/knowledge/time";
import type { MusicTrack } from "@/types/domain";

const zero = { time: 0, duration: 0 };
export const useMusicTime = () => useSyncExternalStore(musicClock.subscribe, musicClock.get, () => zero);

export function useCurrentTrack(): MusicTrack | null {
  return useMusic((s) => s.queue[s.index] ?? null);
}

export function TrackArt({ track, className, rounded = "rounded-xl" }: { track: Pick<MusicTrack, "thumbnailUrl"> | null; className?: string; rounded?: string }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={cn("relative shrink-0 overflow-hidden border border-white/8 bg-white/[0.04]", rounded, className)}>
      {track?.thumbnailUrl && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={track.thumbnailUrl} alt="" referrerPolicy="no-referrer" loading="lazy" className="absolute inset-0 size-full object-cover" onError={() => setBroken(true)} />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-muted">
          <Music2 className="size-1/3 min-h-3 min-w-3" />
        </div>
      )}
    </div>
  );
}

export function FavoriteButton({ track, className }: { track: MusicTrack; className?: string }) {
  const fav = useAppStore((s) => {
    const f = s.musicFavorites[favoriteId(track.videoId)];
    return !!f && !f.deletedAt;
  });
  return (
    <button
      type="button"
      aria-pressed={fav}
      aria-label={fav ? `Quitar ${track.title} de favoritos` : `Añadir ${track.title} a favoritos`}
      title={fav ? "Quitar de favoritos" : "Añadir a favoritos"}
      onClick={(e) => {
        e.stopPropagation();
        const now = toggleFavorite(track);
        toast.success(now ? "Añadida a favoritos" : "Quitada de favoritos");
      }}
      className={cn(
        "grid size-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-white/[0.06]",
        fav ? "text-[rgb(var(--emerald))]" : "text-muted hover:text-fg",
        className,
      )}
    >
      <Heart className={cn("size-4", fav && "fill-current")} />
    </button>
  );
}

export function ProgressBar({ className, compact }: { className?: string; compact?: boolean }) {
  const { time, duration } = useMusicTime();
  const seek = useMusic((s) => s.seek);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? time;
  return (
    <div className={cn("flex items-center gap-2 text-[11px] tabular-nums text-muted", className)}>
      {!compact && <span className="w-10 text-right">{fmtTime(shown)}</span>}
      <Slider
        label="Progreso de la canción"
        valueText={`${fmtTime(shown)} de ${fmtTime(duration)}`}
        value={shown}
        max={Math.max(1, duration)}
        step={1}
        color="var(--emerald)"
        onChange={(v) => setDrag(v)}
        onCommit={(v) => {
          seek(v);
          musicClock.set(v, duration);
          setDrag(null);
        }}
      />
      {!compact && <span className="w-10">{duration ? fmtTime(duration) : "--:--"}</span>}
    </div>
  );
}

export function PlayPauseButton({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const intent = useMusic((s) => s.intent);
  const toggle = useMusic((s) => s.toggle);
  const has = useMusic((s) => s.index >= 0);
  const playing = intent === "play";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!has}
      aria-label={playing ? "Pausar" : "Reproducir"}
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-[rgb(var(--emerald))] text-black shadow-[0_8px_28px_-8px_rgb(var(--emerald)/0.7),inset_0_1px_0_rgb(255_255_255/0.4)] transition-transform hover:scale-105 active:scale-95 disabled:opacity-40",
        size === "sm" ? "size-9" : size === "lg" ? "size-14" : "size-11",
        className,
      )}
    >
      {playing ? <Pause className={cn("fill-current", size === "lg" ? "size-6" : "size-4")} /> : <Play className={cn("translate-x-px fill-current", size === "lg" ? "size-6" : "size-4")} />}
    </button>
  );
}

const iconBtn = "grid size-9 shrink-0 place-items-center rounded-full text-fg/80 transition-colors hover:bg-white/[0.07] hover:text-fg disabled:opacity-35";

export function Transport({ size = "md", extras = true, tight, className }: { size?: "sm" | "md" | "lg"; extras?: boolean; tight?: boolean; className?: string }) {
  const btn = cn(iconBtn, tight && "size-8");
  const prev = useMusic((s) => s.prev);
  const next = useMusic((s) => s.next);
  const repeat = useMusic((s) => s.repeat);
  const cycleRepeat = useMusic((s) => s.cycleRepeat);
  const shuffle = useMusic((s) => s.shuffle);
  const has = useMusic((s) => s.index >= 0);
  const canNext = useMusic((s) => s.index + 1 < s.queue.length || s.repeat !== "off");
  return (
    <div className={cn("flex items-center justify-center", tight ? "gap-1" : "gap-1.5", className)}>
      {extras && (
        <button
          type="button"
          className={btn}
          disabled={!has}
          onClick={() => {
            shuffle();
            toast.success("Cola mezclada");
          }}
          aria-label="Mezclar las siguientes canciones"
          title="Mezclar"
        >
          <Shuffle className="size-4" />
        </button>
      )}
      <button type="button" className={btn} disabled={!has} onClick={() => prev(musicClock.get().time)} aria-label="Anterior" title="Anterior">
        <SkipBack className="size-4.5 fill-current" />
      </button>
      <PlayPauseButton size={size} />
      <button type="button" className={btn} disabled={!has || !canNext} onClick={() => next()} aria-label="Siguiente" title="Siguiente">
        <SkipForward className="size-4.5 fill-current" />
      </button>
      {extras && (
        <button
          type="button"
          className={cn(btn, repeat !== "off" && "text-[rgb(var(--emerald))]")}
          onClick={cycleRepeat}
          aria-label={repeat === "off" ? "Repetir: desactivado" : repeat === "all" ? "Repetir: toda la cola" : "Repetir: esta canción"}
          title={repeat === "off" ? "Repetir" : repeat === "all" ? "Repetir cola" : "Repetir canción"}
        >
          {repeat === "one" ? <Repeat1 className="size-4" /> : <Repeat className="size-4" />}
        </button>
      )}
    </div>
  );
}

export function VolumeControl({ className }: { className?: string }) {
  const volume = useMusic((s) => s.volume);
  const muted = useMusic((s) => s.muted);
  const setVolume = useMusic((s) => s.setVolume);
  const toggleMute = useMusic((s) => s.toggleMute);
  const v = muted ? 0 : volume;
  const Icon = v === 0 ? VolumeX : v < 50 ? Volume1 : Volume2;
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      <button type="button" onClick={toggleMute} className={cn(iconBtn, "size-8")} aria-label={muted ? "Activar sonido" : "Silenciar"} title={muted ? "Activar sonido" : "Silenciar"}>
        <Icon className="size-4" />
      </button>
      <Slider label="Volumen" valueText={`${v}%`} value={v} max={100} onChange={setVolume} className="w-24" color="var(--emerald)" />
    </div>
  );
}

export function QueueList({ className, onPicked }: { className?: string; onPicked?: () => void }) {
  const queue = useMusic((s) => s.queue);
  const index = useMusic((s) => s.index);
  const jump = useMusic((s) => s.jump);
  const removeAt = useMusic((s) => s.removeAt);
  const move = useMusic((s) => s.move);
  const clearQueue = useMusic((s) => s.clearQueue);
  if (!queue.length)
    return (
      <div className={cn("flex flex-col items-center gap-2 py-8 text-center text-xs text-muted", className)}>
        <ListMusic className="size-5" />
        La cola está vacía. Busca una canción y pulsa reproducir o «Añadir a la cola».
      </div>
    );
  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span>
          {queue.length} {queue.length === 1 ? "canción" : "canciones"}
        </span>
        {queue.length > 1 && (
          <button type="button" className="font-medium text-accent hover:underline" onClick={clearQueue}>
            Vaciar siguientes
          </button>
        )}
      </div>
      <ol className="space-y-1" aria-label="Cola de reproducción">
        {queue.map((t, i) => (
          <li
            key={t.videoId}
            className={cn("group flex items-center gap-2.5 rounded-xl px-2 py-1.5", i === index ? "bg-[rgb(var(--emerald)/0.1)]" : "hover:bg-white/[0.04]")}
            aria-current={i === index ? "true" : undefined}
          >
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
              onClick={() => {
                jump(i);
                onPicked?.();
              }}
              aria-label={`Reproducir ${t.title}`}
            >
              <TrackArt track={t} className="size-9" rounded="rounded-lg" />
              <span className="min-w-0">
                <span className={cn("block truncate text-[13px] font-medium", i === index ? "text-[rgb(var(--emerald))]" : "text-fg")}>{t.title}</span>
                <span className="block truncate text-[11px] text-muted">{t.channelTitle}</span>
              </span>
            </button>
            <div className="flex shrink-0 items-center opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <button type="button" className={cn(iconBtn, "size-7")} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Subir ${t.title}`}>
                <ChevronUp className="size-3.5" />
              </button>
              <button type="button" className={cn(iconBtn, "size-7")} disabled={i === queue.length - 1} onClick={() => move(i, i + 1)} aria-label={`Bajar ${t.title}`}>
                <ChevronDown className="size-3.5" />
              </button>
              <button type="button" className={cn(iconBtn, "size-7")} onClick={() => removeAt(i)} aria-label={`Quitar ${t.title} de la cola`}>
                <X className="size-3.5" />
              </button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
