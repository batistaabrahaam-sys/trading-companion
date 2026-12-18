"use client";

import { useState } from "react";
import { ListEnd, ListPlus, Pause, Play, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useCollection } from "@/lib/store/hooks";
import { useMusic } from "@/lib/music/player-store";
import { addToPlaylist, createPlaylist } from "@/lib/music/library";
import { fmtDuration } from "@/lib/knowledge/time";
import { FavoriteButton, TrackArt } from "@/components/music/controls";
import type { MusicTrack } from "@/types/domain";

const act = "grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-white/[0.06] hover:text-fg";

/** One song in a list: cover, title, channel, duration and actions. Playing it queues the whole list. */
export function TrackRow({
  track,
  list,
  index,
  meta,
  onRemove,
  removeLabel,
}: {
  track: MusicTrack;
  /** the list this row belongs to (becomes the queue when played) */
  list: MusicTrack[];
  index?: number;
  meta?: React.ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
}) {
  const current = useMusic((s) => s.queue[s.index]?.videoId === track.videoId);
  const playing = useMusic((s) => current && s.intent === "play");
  const [pick, setPick] = useState(false);
  const toggle = () => {
    const st = useMusic.getState();
    if (current) st.toggle();
    else st.play(track, list);
  };
  return (
    <li
      className={cn(
        "group flex items-center gap-3 rounded-2xl px-2 py-1.5 transition-colors",
        current ? "bg-[rgb(var(--emerald)/0.08)] ring-1 ring-[rgb(var(--emerald)/0.25)] ring-inset" : "hover:bg-white/[0.04]",
      )}
    >
      {index != null && <span className="hidden w-5 shrink-0 text-right text-xs text-muted tabular-nums sm:block">{index + 1}</span>}
      <button type="button" onClick={toggle} className="relative shrink-0" aria-label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}>
        <TrackArt track={track} className="h-12 w-16 sm:h-14 sm:w-20" />
        <span
          className={cn(
            "absolute inset-0 grid place-items-center rounded-xl bg-black/45 text-white transition-opacity",
            current ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
          )}
        >
          {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className={cn("line-clamp-2 text-[13px] leading-snug font-medium sm:line-clamp-1", current ? "text-[rgb(var(--emerald))]" : "text-fg")}>{track.title}</p>
        <p className="truncate text-[11px] text-muted">
          {track.channelTitle}
          {track.durationSec > 0 && <span className="tabular-nums"> · {fmtDuration(track.durationSec)}</span>}
          {meta && <span> · {meta}</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center">
        <FavoriteButton track={track} />
        <button
          type="button"
          className={cn(act, "hidden sm:grid")}
          title="Añadir a la cola"
          aria-label={`Añadir ${track.title} a la cola`}
          onClick={() => {
            useMusic.getState().enqueue(track);
            toast.success("Añadida a la cola");
          }}
        >
          <ListEnd className="size-4" />
        </button>
        <button type="button" className={act} title="Añadir a una playlist" aria-label={`Añadir ${track.title} a una playlist`} onClick={() => setPick(true)}>
          <ListPlus className="size-4" />
        </button>
        {onRemove && (
          <button type="button" className={act} title={removeLabel ?? "Quitar"} aria-label={`${removeLabel ?? "Quitar"}: ${track.title}`} onClick={onRemove}>
            <X className="size-4" />
          </button>
        )}
      </div>
      <PlaylistPicker track={track} open={pick} onOpenChange={setPick} />
    </li>
  );
}

export function PlaylistPicker({ track, open, onOpenChange }: { track: MusicTrack; open: boolean; onOpenChange: (v: boolean) => void }) {
  const playlists = useCollection("musicPlaylists");
  const [name, setName] = useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Añadir a una playlist" description={track.title}>
        <ul className="space-y-1">
          {playlists
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name))
            .map((p) => {
              const has = p.tracks.some((t) => t.videoId === track.videoId);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    disabled={has}
                    onClick={() => {
                      addToPlaylist(p.id, track);
                      toast.success(`Añadida a «${p.name}»`);
                      onOpenChange(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm hover:bg-white/[0.05] disabled:opacity-50"
                  >
                    <span className="truncate">{p.name}</span>
                    <span className="text-xs text-muted">{has ? "Ya está" : `${p.tracks.length} canciones`}</span>
                  </button>
                </li>
              );
            })}
        </ul>
        {!playlists.length && <p className="mb-3 text-xs text-muted">Aún no tienes playlists. Crea la primera:</p>}
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const p = createPlaylist(name, "", [track]);
            toast.success(`Playlist «${p.name}» creada`);
            setName("");
            onOpenChange(false);
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nueva playlist…" aria-label="Nombre de la nueva playlist" maxLength={80} />
          <Button type="submit" variant="primary" disabled={!name.trim()}>
            <Plus /> Crear
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
