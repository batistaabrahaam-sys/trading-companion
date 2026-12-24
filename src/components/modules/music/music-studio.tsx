"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Clock, Disc3, Headphones, Heart, History, ListMusic, Loader2, Pencil, Play, Plus, Search, Shuffle, Trash2, X, ArrowLeft, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shell/page-header";
import { GlassPanel, PanelHeader, EmptyState, PageSkeleton } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Input, Textarea, Field } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useCollection, useHydrated, useShowTrading } from "@/lib/store/hooks";
import { useMusic, useMusicSlot } from "@/lib/music/player-store";
import { searchMusic, MusicApiError } from "@/lib/music/api";
import { clearHistory, createPlaylist, deletePlaylist, removeFavorite, removeFromPlaylist, removeHistory, renamePlaylist } from "@/lib/music/library";
import { useKnowledgeStatus } from "@/components/modules/knowledge/hooks";
import { FavoriteButton, ProgressBar, QueueList, TrackArt, Transport, VolumeControl, useCurrentTrack } from "@/components/music/controls";
import { TrackRow } from "./track-row";
import { fmtDuration } from "@/lib/knowledge/time";
import type { MusicPlaylist, MusicTrack } from "@/types/domain";
import { loadYouTubeApi } from "@/lib/youtube-iframe";

type Tab = "search" | "favorites" | "playlists" | "history";
type Scope = "music" | "all";

/* Quick searches: each one runs a real YouTube search (nothing is pre-filled). */
const MOODS = ["Lo-fi para concentrarse", "Deep focus", "Música para trading", "Workout motivation", "Jazz relajante", "Synthwave", "Clásica para estudiar", "Reggaeton"];

/* Search state survives navigation while the app is open. */
let memo: { query: string; scope: Scope; tracks: MusicTrack[]; searched: string } = { query: "", scope: "music", tracks: [], searched: "" };

const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
function ago(iso: string) {
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const abs = Math.abs(s);
  if (abs < 60) return "ahora";
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}

export function MusicStudio() {
  const trading = useShowTrading();
  const hydrated = useHydrated();
  const status = useKnowledgeStatus();
  const [tab, setTab] = useState<Tab>("search");
  const favorites = useCollection("musicFavorites");
  const playlists = useCollection("musicPlaylists");
  const history = useCollection("musicHistory");

  // warm the YouTube player script so the first play starts right away
  useEffect(() => {
    void loadYouTubeApi().catch(() => undefined);
  }, []);

  if (!hydrated) return <PageSkeleton />;

  const favList = [...favorites].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const histList = [...history].sort((a, b) => b.playedAt.localeCompare(a.playedAt));

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Music Studio" title={trading ? "Tu banda sonora para operar y entrenar" : "Tu banda sonora para enfocarte y entrenar"} description="Busca en YouTube, guarda favoritas, crea playlists y sigue escuchando mientras navegas por la app." />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="order-2 min-w-0 space-y-5 xl:order-1">
          <SearchPanel configured={status?.youtube ?? null} onSearch={() => setTab("search")} />

          <Segmented
            value={tab}
            onChange={setTab}
            className="w-full sm:w-auto"
            options={[
              { value: "search", label: "Resultados" },
              { value: "favorites", label: `Favoritos${favList.length ? ` · ${favList.length}` : ""}` },
              { value: "playlists", label: `Playlists${playlists.length ? ` · ${playlists.length}` : ""}` },
              { value: "history", label: "Historial" },
            ]}
          />

          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
            {tab === "search" && <Results configured={status?.youtube ?? null} />}
            {tab === "favorites" && <Favorites list={favList} />}
            {tab === "playlists" && <Playlists playlists={playlists} />}
            {tab === "history" && <HistoryView list={histList} />}
          </motion.div>
        </div>

        <aside className="order-1 space-y-5 xl:sticky xl:top-4 xl:order-2">
          <NowPlaying />
        </aside>
      </div>
    </div>
  );
}

/* --------------------------------- search --------------------------------- */
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
function useSearchMemo() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  return memo;
}
let searchState: { loading: boolean; error: string | null } = { loading: false, error: null };

function SearchPanel({ configured, onSearch }: { configured: boolean | null; onSearch: () => void }) {
  const trading = useShowTrading();
  const m = useSearchMemo();
  const [query, setQuery] = useState(m.query);
  const [scope, setScope] = useState<Scope>(m.scope);
  const ctrl = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const run = useCallback(
    async (q: string, sc: Scope) => {
      const clean = q.trim();
      if (clean.length < 2 || configured === false) return;
      const key = `${sc}:${clean.toLowerCase()}`;
      if (key === memo.searched) return;
      ctrl.current?.abort();
      const ac = new AbortController();
      ctrl.current = ac;
      searchState = { loading: true, error: null };
      memo = { ...memo, searched: key };
      emit();
      onSearch();
      try {
        const r = await searchMusic(clean, sc, ac.signal);
        if (ac.signal.aborted) return;
        memo = { ...memo, tracks: r.tracks };
        searchState = { loading: false, error: null };
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
        memo = { ...memo, searched: "" };
        searchState = { loading: false, error: e instanceof MusicApiError ? e.message : "No se pudo buscar." };
      }
      emit();
    },
    [configured, onSearch],
  );

  // debounce: search 500 ms after the user stops typing
  useEffect(() => {
    memo = { ...memo, query, scope };
    const t = setTimeout(() => void run(query, scope), 500);
    return () => clearTimeout(t);
  }, [query, scope, run]);

  return (
    <GlassPanel className="relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[rgb(var(--violet)/0.22)] blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-28 left-10 size-64 rounded-full bg-[rgb(var(--emerald)/0.14)] blur-3xl" aria-hidden />
      <div className="relative space-y-3">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            memo = { ...memo, searched: "" };
            void run(query, scope);
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label className="glass-inset flex h-12 flex-1 items-center gap-2.5 rounded-2xl px-4 focus-within:ring-2 focus-within:ring-[rgb(var(--emerald)/0.5)]">
            <Search className="size-4.5 shrink-0 text-muted" />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Canciones, artistas, géneros o títulos de vídeo…"
              aria-label="Buscar música en YouTube"
              className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
              maxLength={100}
              disabled={configured === false}
            />
            {searchState.loading && <Loader2 className="size-4 animate-spin text-muted" aria-label="Buscando" />}
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="grid size-7 place-items-center rounded-lg text-muted hover:text-fg"
                aria-label="Borrar búsqueda"
              >
                <X className="size-4" />
              </button>
            )}
          </label>
          <Segmented
            value={scope}
            onChange={setScope}
            className="h-12 items-center self-stretch sm:self-auto"
            options={[
              { value: "music", label: "Música" },
              { value: "all", label: "Todo YouTube" },
            ]}
          />
        </form>
        <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5">
          {MOODS.filter((m) => trading || !m.includes("trading")).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setQuery(m)}
              disabled={configured === false}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-40",
                query === m ? "border-[rgb(var(--emerald)/0.5)] bg-[rgb(var(--emerald)/0.12)] text-[rgb(var(--emerald))]" : "border-white/10 bg-white/[0.03] text-fg/80 hover:bg-white/[0.07]",
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
    </GlassPanel>
  );
}

function Results({ configured }: { configured: boolean | null }) {
  const m = useSearchMemo();
  if (configured === false)
    return (
      <GlassPanel>
        <EmptyState
          icon={<KeyRound />}
          title="Falta configurar la YouTube Data API"
          description="El servidor necesita la variable YOUTUBE_API_KEY (la misma que usa ICT Knowledge). Añádela como Secret en Cloudflare → Workers → Settings → Variables and Secrets."
        />
      </GlassPanel>
    );
  if (searchState.error)
    return (
      <GlassPanel>
        <EmptyState icon={<Search />} title="No se pudo buscar" description={searchState.error} />
      </GlassPanel>
    );
  if (searchState.loading && !m.tracks.length)
    return (
      <GlassPanel className="space-y-2" aria-busy="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 p-1.5">
            <div className="skeleton h-14 w-20 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3.5 w-2/3" />
              <div className="skeleton h-3 w-1/3" />
            </div>
          </div>
        ))}
      </GlassPanel>
    );
  if (!m.searched && !m.tracks.length)
    return (
      <GlassPanel>
        <EmptyState icon={<Headphones />} title="Busca tu primera canción" description="Escribe un artista, una canción o un género, o elige una de las búsquedas rápidas." />
      </GlassPanel>
    );
  if (!m.tracks.length)
    return (
      <GlassPanel>
        <EmptyState icon={<Search />} title="Sin resultados reproducibles" description="YouTube no devolvió vídeos que se puedan reproducir fuera de YouTube para esta búsqueda. Prueba con otras palabras o con «Todo YouTube»." />
      </GlassPanel>
    );
  return (
    <GlassPanel className={cn("transition-opacity", searchState.loading && "opacity-60")}>
      <PanelHeader
        title="Resultados de YouTube"
        subtitle={`${m.tracks.length} vídeos para «${m.query.trim()}»`}
        icon={<Search />}
        action={
          <Button size="sm" variant="primary" onClick={() => useMusic.getState().play(m.tracks[0], m.tracks)}>
            <Play className="fill-current" /> Reproducir todo
          </Button>
        }
      />
      <ul className="space-y-1" aria-label="Resultados de la búsqueda">
        {m.tracks.map((t) => (
          <TrackRow key={t.videoId} track={t} list={m.tracks} />
        ))}
      </ul>
      <p className="mt-3 text-[11px] text-muted">Resultados de la YouTube Data API. Se reproducen con el reproductor oficial de YouTube; no se descarga ni se extrae audio.</p>
    </GlassPanel>
  );
}

/* ------------------------------- now playing ------------------------------- */
function NowPlaying() {
  const track = useCurrentTrack();
  const minimized = useMusic((s) => s.minimized);
  const open = useMusic((s) => s.open);
  const error = useMusic((s) => s.error);
  const setSlot = useMusicSlot((s) => s.set);
  const slotRef = useCallback((el: HTMLDivElement | null) => setSlot(el), [setSlot]);

  return (
    <GlassPanel className="relative overflow-hidden p-3 sm:p-4">
      <div className="pointer-events-none absolute -top-20 -left-10 size-60 rounded-full bg-[rgb(var(--emerald)/0.16)] blur-3xl" aria-hidden />
      <div className="relative">
        <PanelHeader title="Sonando ahora" icon={<Disc3 />} subtitle={track ? track.channelTitle : "Nada en reproducción"} />
        {/* The persistent YouTube player is positioned over this box while it is visible. */}
        <div ref={slotRef} data-music-slot className="relative aspect-video min-h-[200px] w-full overflow-hidden rounded-2xl border border-white/8 bg-black">
          <TrackArt track={track} className="absolute inset-0 border-0 opacity-50" rounded="rounded-2xl" />
          {track && (!open || minimized) && (
            <button
              type="button"
              onClick={() => useMusic.getState().resume()}
              className="absolute inset-0 grid place-items-center bg-black/30 text-snow"
              aria-label={`Continuar ${track.title}`}
            >
              <span className="grid size-14 place-items-center rounded-full bg-[rgb(var(--emerald))] text-black shadow-lg">
                <Play className="size-6 translate-x-0.5 fill-current" />
              </span>
            </button>
          )}
          {!track && (
            <div className="absolute inset-0 grid place-items-center text-center text-xs text-muted">
              <div className="space-y-2">
                <Headphones className="mx-auto size-7" />
                <p>Elige una canción para empezar</p>
              </div>
            </div>
          )}
        </div>
        {track && (
          <div className="mt-3 space-y-2">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-display text-[15px] leading-snug font-semibold">{track.title}</p>
                <p className="truncate text-xs text-muted">{track.channelTitle}</p>
              </div>
              <FavoriteButton track={track} />
            </div>
            {error && (
              <p role="status" className="text-xs text-danger">
                {error}
              </p>
            )}
            <ProgressBar />
            <Transport size="lg" />
            <div className="flex items-center justify-between">
              <VolumeControl />
              <a href={`https://www.youtube.com/watch?v=${track.videoId}`} target="_blank" rel="noopener noreferrer" className="text-[11px] text-muted hover:text-fg hover:underline">
                Ver en YouTube
              </a>
            </div>
          </div>
        )}
        <div className="mt-4 border-t border-white/6 pt-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted uppercase">
            <ListMusic className="size-3.5" /> Cola
          </p>
          <QueueList className="scrollbar-thin max-h-72 overflow-y-auto pr-1" />
        </div>
      </div>
    </GlassPanel>
  );
}

/* -------------------------------- favorites -------------------------------- */
function Favorites({ list }: { list: MusicTrack[] }) {
  if (!list.length)
    return (
      <GlassPanel>
        <EmptyState icon={<Heart />} title="Aún no tienes favoritas" description="Pulsa el corazón en cualquier canción para guardarla aquí." />
      </GlassPanel>
    );
  return (
    <GlassPanel>
      <PanelHeader
        title="Tus favoritas"
        subtitle={`${list.length} ${list.length === 1 ? "canción" : "canciones"}`}
        icon={<Heart />}
        action={<PlayAll list={list} />}
      />
      <ul className="space-y-1">
        {list.map((t, i) => (
          <TrackRow
            key={t.videoId}
            track={t}
            list={list}
            index={i}
            removeLabel="Quitar de favoritos"
            onRemove={() => {
              removeFavorite(t.videoId);
              toast.success("Quitada de favoritos");
            }}
          />
        ))}
      </ul>
    </GlassPanel>
  );
}

function PlayAll({ list }: { list: MusicTrack[] }) {
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          const shuffled = [...list].sort(() => Math.random() - 0.5);
          useMusic.getState().play(shuffled[0], shuffled);
        }}
        aria-label="Reproducir en aleatorio"
      >
        <Shuffle />
      </Button>
      <Button size="sm" variant="primary" onClick={() => useMusic.getState().play(list[0], list)}>
        <Play className="fill-current" /> Reproducir
      </Button>
    </>
  );
}

/* -------------------------------- playlists -------------------------------- */
function Playlists({ playlists }: { playlists: MusicPlaylist[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<MusicPlaylist | "new" | null>(null);
  const sorted = useMemo(() => [...playlists].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [playlists]);
  const current = playlists.find((p) => p.id === openId) ?? null;

  return (
    <>
      {current ? (
        <PlaylistDetail playlist={current} onBack={() => setOpenId(null)} onEdit={() => setEditing(current)} />
      ) : (
        <GlassPanel>
          <PanelHeader
            title="Tus playlists"
            subtitle={sorted.length ? `${sorted.length} playlists` : undefined}
            icon={<ListMusic />}
            action={
              <Button size="sm" variant="primary" onClick={() => setEditing("new")}>
                <Plus /> Nueva
              </Button>
            }
          />
          {!sorted.length ? (
            <EmptyState icon={<ListMusic />} title="Crea tu primera playlist" description="Agrupa canciones para tus sesiones de trading, el gimnasio o el estudio." compact />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
              {sorted.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => setOpenId(p.id)} className="group w-full rounded-2xl p-2 text-left transition-colors hover:bg-white/[0.04]">
                    <Cover playlist={p} />
                    <p className="mt-2 truncate text-[13px] font-semibold">{p.name}</p>
                    <p className="truncate text-[11px] text-muted">
                      {p.tracks.length} {p.tracks.length === 1 ? "canción" : "canciones"}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
      )}
      <PlaylistDialog
        value={editing}
        onClose={() => setEditing(null)}
        onCreated={(id) => {
          setOpenId(id);
        }}
      />
    </>
  );
}

function Cover({ playlist, big }: { playlist: MusicPlaylist; big?: boolean }) {
  const thumbs = playlist.tracks.slice(0, 4);
  return (
    <div className={cn("relative aspect-square overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-br from-[rgb(var(--violet)/0.35)] to-[rgb(var(--emerald)/0.2)]", big && "w-36 shrink-0 sm:w-44")}>
      {thumbs.length >= 4 ? (
        <div className="grid size-full grid-cols-2">
          {thumbs.map((t) => (
            <TrackArt key={t.videoId} track={t} className="size-full border-0" rounded="rounded-none" />
          ))}
        </div>
      ) : thumbs.length ? (
        <TrackArt track={thumbs[0]} className="absolute inset-0 border-0" rounded="rounded-none" />
      ) : (
        <div className="absolute inset-0 grid place-items-center text-fg/70">
          <ListMusic className="size-8" />
        </div>
      )}
    </div>
  );
}

function PlaylistDetail({ playlist, onBack, onEdit }: { playlist: MusicPlaylist; onBack: () => void; onEdit: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const total = playlist.tracks.reduce((a, t) => a + (t.durationSec || 0), 0);
  return (
    <GlassPanel>
      <button type="button" onClick={onBack} className="mb-3 inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
        <ArrowLeft className="size-3.5" /> Playlists
      </button>
      <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-end">
        <Cover playlist={playlist} big />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[rgb(var(--emerald))] uppercase">Playlist</p>
          <h2 className="font-display text-2xl font-semibold tracking-tight break-words">{playlist.name}</h2>
          {playlist.description && <p className="text-sm text-muted">{playlist.description}</p>}
          <p className="text-xs text-muted">
            {playlist.tracks.length} {playlist.tracks.length === 1 ? "canción" : "canciones"}
            {total > 0 && ` · ${fmtDuration(total)}`}
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {playlist.tracks.length > 0 && <PlayAll list={playlist.tracks} />}
            <Button size="sm" variant="glass" onClick={onEdit}>
              <Pencil /> Editar
            </Button>
            <Button size="sm" variant="danger" onClick={() => setConfirm(true)}>
              <Trash2 /> Eliminar
            </Button>
          </div>
        </div>
      </div>
      {!playlist.tracks.length ? (
        <EmptyState icon={<Plus />} title="Playlist vacía" description="Añade canciones desde los resultados, favoritos o el historial con el botón de lista." compact />
      ) : (
        <ul className="space-y-1">
          {playlist.tracks.map((t, i) => (
            <TrackRow key={t.videoId} track={t} list={playlist.tracks} index={i} removeLabel="Quitar de la playlist" onRemove={() => removeFromPlaylist(playlist.id, t.videoId)} />
          ))}
        </ul>
      )}
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title="¿Eliminar playlist?" description={`«${playlist.name}» se eliminará en todos tus dispositivos. Las canciones siguen en favoritos e historial.`}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                deletePlaylist(playlist.id);
                toast.success("Playlist eliminada");
                setConfirm(false);
                onBack();
              }}
            >
              <Trash2 /> Eliminar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </GlassPanel>
  );
}

function PlaylistDialog({ value, onClose, onCreated }: { value: MusicPlaylist | "new" | null; onClose: () => void; onCreated: (id: string) => void }) {
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      {value && (
        <DialogContent title={value === "new" ? "Nueva playlist" : "Editar playlist"}>
          <PlaylistForm key={value === "new" ? "new" : value.id} value={value} onClose={onClose} onCreated={onCreated} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function PlaylistForm({ value, onClose, onCreated }: { value: MusicPlaylist | "new"; onClose: () => void; onCreated: (id: string) => void }) {
  const isNew = value === "new";
  const [name, setName] = useState(isNew ? "" : value.name);
  const [desc, setDesc] = useState(isNew ? "" : value.description);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        if (value === "new") {
          const p = createPlaylist(name, desc);
          toast.success("Playlist creada");
          onCreated(p.id);
        } else {
          renamePlaylist(value.id, name, desc);
          toast.success("Playlist actualizada");
        }
        onClose();
      }}
    >
      <Field label="Nombre">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus placeholder="Ej. Sesión de Nueva York" />
      </Field>
      <Field label="Descripción (opcional)">
        <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} rows={3} />
      </Field>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          {isNew ? "Crear" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}

/* --------------------------------- history --------------------------------- */
function HistoryView({ list }: { list: (MusicTrack & { playedAt: string; playCount: number })[] }) {
  const [confirm, setConfirm] = useState(false);
  if (!list.length)
    return (
      <GlassPanel>
        <EmptyState icon={<History />} title="Sin historial todavía" description="Las canciones que escuches aparecerán aquí." />
      </GlassPanel>
    );
  return (
    <GlassPanel>
      <PanelHeader
        title="Escuchado recientemente"
        subtitle={`${list.length} canciones`}
        icon={<Clock />}
        action={
          <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}>
            <Trash2 /> Borrar historial
          </Button>
        }
      />
      <ul className="space-y-1">
        {list.map((t) => (
          <TrackRow
            key={t.videoId}
            track={t}
            list={list}
            meta={
              <>
                {ago(t.playedAt)}
                {t.playCount > 1 && ` · ${t.playCount} veces`}
              </>
            }
            removeLabel="Quitar del historial"
            onRemove={() => removeHistory(t.videoId)}
          />
        ))}
      </ul>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title="¿Borrar el historial?" description="Se borra en todos tus dispositivos. Favoritos y playlists no cambian.">
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                clearHistory();
                toast.success("Historial borrado");
                setConfirm(false);
              }}
            >
              <Trash2 /> Borrar
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </GlassPanel>
  );
}
