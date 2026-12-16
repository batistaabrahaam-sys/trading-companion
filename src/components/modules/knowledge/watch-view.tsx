"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bot, Captions, CheckCircle2, Circle, ExternalLink, Gauge, Heart, NotebookPen, Pencil, RotateCcw, Tags } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated } from "@/lib/store/hooks";
import { ApiError } from "@/lib/knowledge/api";
import { CATEGORIES, CATEGORY_LABEL, classify } from "@/lib/knowledge/categories";
import { videoStateId } from "@/lib/knowledge/ids";
import { loadVideo } from "@/lib/knowledge/library";
import { patchVideoState, useVideoState } from "@/lib/knowledge/state";
import { fmtDuration } from "@/lib/knowledge/time";
import type { Transcript } from "@/lib/knowledge/transcript";
import { getTranscript } from "@/lib/knowledge/transcripts";
import type { VideoItem } from "@/lib/knowledge/types";
import { Button } from "@/components/ui/button";
import { ErrorState, GlassPanel, Skeleton } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { AiPanel, Timed } from "./ai-panel";
import { useKnowledgeStatus } from "./hooks";
import { NotesPanel } from "./notes-panel";
import { createClock, useClock, YouTubePlayer, type Clock, type PlayerHandle } from "./player";
import { MissingKey, fmtDate } from "./shared";
import { TranscriptPanel } from "./transcript-panel";

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
type Tab = "ai" | "notes" | "transcript";

/** Speed chips: own component so the 500 ms clock does not re-render the page. */
function Speed({ clock, onRate }: { clock: Clock; onRate: (r: number) => void }) {
  const { rate } = useClock(clock);
  return (
    <div className="glass-inset flex items-center gap-0.5 rounded-xl p-1" role="group" aria-label="Velocidad de reproducción">
      <Gauge className="mx-1 size-3.5 text-muted" aria-hidden />
      {RATES.map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={rate === r}
          onClick={() => onRate(r)}
          className={cn(
            "h-7 rounded-lg px-2 text-[11.5px] font-medium tabular-nums transition",
            rate === r ? "bg-white/10 text-fg" : "text-muted hover:text-fg",
          )}
        >
          {r}×
        </button>
      ))}
    </div>
  );
}

function CategoryEditor({ video }: { video: VideoItem }) {
  const state = useVideoState(video.id);
  const auto = useMemo(() => classify(video.title, video.description), [video.title, video.description]);
  const current = state?.categories ?? auto;
  const [edit, setEdit] = useState(false);
  const toggle = (id: string) => {
    const next = current.includes(id) ? current.filter((c) => c !== id) : [...current, id];
    patchVideoState(video, { categories: next });
  };
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Tags className="size-3.5 text-muted" aria-hidden />
      {(edit ? CATEGORIES.map((c) => c.id) : current).map((id) => {
        const on = current.includes(id);
        return edit ? (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(id)}
            className={cn(
              "rounded-full border px-2 py-0.5 text-[11px] transition",
              on ? "border-accent/40 bg-accent/12 text-accent" : "border-white/10 text-muted hover:text-fg",
            )}
          >
            {CATEGORY_LABEL[id]}
          </button>
        ) : (
          <span key={id} className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-fg/80">
            {CATEGORY_LABEL[id]}
          </span>
        );
      })}
      {!edit && !current.length && <span className="text-[11px] text-muted">Sin categoría</span>}
      <button type="button" onClick={() => setEdit((v) => !v)} className="inline-flex items-center gap-1 px-1 text-[11px] text-muted hover:text-fg">
        <Pencil className="size-3" /> {edit ? "Listo" : "Editar"}
      </button>
      {edit && state?.categories && (
        <button
          type="button"
          onClick={() => patchVideoState(video, { categories: null })}
          className="inline-flex items-center gap-1 px-1 text-[11px] text-muted hover:text-fg"
        >
          <RotateCcw className="size-3" /> Automáticas
        </button>
      )}
    </div>
  );
}

function Description({ text, onSeek, max }: { text: string; onSeek: (s: number) => void; max: number }) {
  const [open, setOpen] = useState(false);
  if (!text.trim()) return null;
  return (
    <div className="glass-inset rounded-xl p-3">
      <p className={cn("text-[12.5px] leading-relaxed whitespace-pre-wrap text-fg/80", !open && "line-clamp-3")}>
        <Timed text={text} onSeek={onSeek} max={max} />
      </p>
      <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-[11.5px] font-medium text-accent hover:underline">
        {open ? "Mostrar menos" : "Mostrar descripción completa"}
      </button>
    </div>
  );
}

export function WatchView({ videoId, t }: { videoId: string; t?: number | null }) {
  const hydrated = useHydrated();
  const status = useKnowledgeStatus();
  const [video, setVideo] = useState<VideoItem | null>(null);
  const [error, setError] = useState<{
    msg: string;
    missingKey: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [tLoading, setTLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("ai");
  const clock = useMemo(() => createClock(), []);
  const player = useRef<PlayerHandle>(null);
  const playerBox = useRef<HTMLDivElement>(null);
  const state = useVideoState(videoId);
  const creators = useCollection("creators");

  useEffect(() => {
    let live = true;
    loadVideo(videoId)
      .then((v) => {
        if (!live) return;
        if (v) setVideo(v);
        else
          setError({
            msg: "Este vídeo no existe, es privado o ya no es público.",
            missingKey: false,
          });
      })
      .catch(
        (e) =>
          live &&
          setError({
            msg: e instanceof ApiError ? e.message : "No se pudo cargar el vídeo.",
            missingKey: e instanceof ApiError && e.status === 503,
          }),
      );
    return () => {
      live = false;
    };
  }, [videoId, attempt]);

  useEffect(() => {
    let live = true;
    getTranscript(videoId)
      .then((tr) => live && setTranscript(tr))
      .catch(() => {})
      .finally(() => live && setTLoading(false));
    return () => {
      live = false;
    };
  }, [videoId]);

  // Where to start: ?t= from a link, else resume where the user left it (read once: later saves do not move the player).
  const start = useMemo(() => {
    if (!hydrated || !video) return null;
    if (t != null && t >= 0) return t;
    const p = useAppStore.getState().videoStates[videoStateId(video.id)]?.progressSec ?? 0;
    const dur = video.durationSec;
    return p > 10 && (!dur || p < dur - 30) ? p : 0;
  }, [hydrated, video, t]);

  /* ------------------------------ progress ------------------------------ */
  const save = useCallback(
    (ended = false) => {
      if (!video) return;
      const { time, duration } = clock.get();
      if (time < 3 && !ended) return;
      const dur = duration || video.durationSec;
      const prev = useAppStore.getState().videoStates[videoStateId(video.id)];
      patchVideoState(
        { ...video, durationSec: dur },
        {
          progressSec: ended ? dur : Math.floor(time),
          durationSec: Math.floor(dur),
          lastWatchedAt: new Date().toISOString(),
          watched: !!prev?.watched || ended || (dur > 0 && time / dur >= 0.9),
        },
      );
    },
    [video, clock],
  );
  useEffect(() => {
    if (!video) return;
    const id = setInterval(() => clock.get().playing && save(), 15_000);
    const hide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
      save();
    };
  }, [video, clock, save]);

  const seek = useCallback((sec: number) => {
    player.current?.seek(sec);
    const box = playerBox.current;
    if (box && getComputedStyle(box).position !== "sticky") {
      const r = box.getBoundingClientRect();
      if (r.bottom < 80 || r.top > window.innerHeight - 80) box.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  const creator = video ? creators.find((c) => c.channelId === video.channelId) : undefined;
  const back = creator ? `/app/knowledge/c/${creator.id}` : "/app/knowledge";

  if (error)
    return (
      <div className="space-y-4">
        <Link href="/app/knowledge" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-fg">
          <ArrowLeft className="size-4" /> Biblioteca
        </Link>
        {error.missingKey || status?.youtube === false ? (
          <MissingKey name="YOUTUBE_API_KEY" what="Para cargar los datos del vídeo hace falta la clave de la API de YouTube." />
        ) : null}
        <GlassPanel>
          <ErrorState
            message={error.msg}
            onRetry={() => {
              setError(null);
              setAttempt((n) => n + 1);
            }}
          />
          <p className="pb-2 text-center text-xs">
            <a className="text-accent hover:underline" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer">
              Abrir en YouTube
            </a>
          </p>
        </GlassPanel>
      </div>
    );

  if (!video)
    return (
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]" aria-busy>
        <div className="space-y-3">
          <Skeleton className="aspect-video w-full rounded-2xl" />
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
        <Skeleton className="hidden h-[70dvh] rounded-3xl xl:block" />
      </div>
    );

  // Phones (portrait): the player stays pinned on top, so panels take the rest of the screen.
  const mobileH = "max-lg:portrait:h-[calc(100dvh_-_(100vw_-_2rem)_*_0.5625_-_11.5rem)] max-lg:portrait:min-h-[340px]";
  const panelH = cn("h-[min(72dvh,640px)] xl:h-[560px]", mobileH);

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
      {/* ------------------------------ player ------------------------------ */}
      <Link href={back} className="-mb-1 inline-flex items-center gap-1.5 justify-self-start text-sm text-muted hover:text-fg xl:col-start-1">
        <ArrowLeft className="size-4" /> {creator?.title ?? video.channelTitle}
      </Link>
      <div
        ref={playerBox}
        className="z-20 min-w-0 scroll-mt-4 xl:col-start-1 max-lg:portrait:sticky max-lg:portrait:top-[calc(env(safe-area-inset-top)+4rem)] lg:max-xl:portrait:sticky lg:max-xl:portrait:top-4"
      >
        {start !== null ? (
          <YouTubePlayer ref={player} videoId={video.id} start={start} clock={clock} title={video.title} onPause={() => save()} onEnded={() => save(true)} />
        ) : (
          <Skeleton className="aspect-video w-full rounded-2xl" />
        )}
      </div>
      <div className="min-w-0 space-y-2.5 xl:col-start-1">
        <h1 className="font-display text-lg leading-snug font-semibold tracking-tight text-balance sm:text-xl">{video.title}</h1>
        <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
          <span className="text-fg/80">{video.channelTitle}</span>·<time dateTime={video.publishedAt}>{fmtDate(video.publishedAt)}</time>
          {video.durationSec > 0 && <>· {fmtDuration(video.durationSec)}</>}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={state?.favorite ? "glass" : "outline"}
            aria-pressed={!!state?.favorite}
            onClick={() => patchVideoState(video, { favorite: !state?.favorite })}
            className={state?.favorite ? "text-danger" : undefined}
          >
            <Heart className={cn(state?.favorite && "fill-current")} /> {state?.favorite ? "Favorito" : "Añadir a favoritos"}
          </Button>
          <Button size="sm" variant="outline" aria-pressed={!!state?.watched} onClick={() => patchVideoState(video, { watched: !state?.watched })}>
            {state?.watched ? <CheckCircle2 className="text-emerald" /> : <Circle />} {state?.watched ? "Visto" : "Marcar como visto"}
          </Button>
          <Speed clock={clock} onRate={(r) => player.current?.setRate(r)} />
          <Button size="sm" variant="ghost" asChild>
            <a href={`${video.url}${clock.get().time > 3 ? `&t=${Math.floor(clock.get().time)}s` : ""}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink /> Abrir en YouTube
            </a>
          </Button>
        </div>
        <CategoryEditor video={video} />
        <Description text={video.description} onSeek={seek} max={video.durationSec} />
      </div>

      {/* --------------------------- panel switcher --------------------------- */}
      <div className="xl:col-start-1">
        <div className="xl:hidden">
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            className="flex w-full"
            options={[
              {
                value: "ai",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Bot className="size-3.5" /> IA
                  </span>
                ),
              },
              {
                value: "notes",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <NotebookPen className="size-3.5" /> Apuntes
                  </span>
                ),
              },
              {
                value: "transcript",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Captions className="size-3.5" /> Transcripción
                  </span>
                ),
              },
            ]}
          />
        </div>
        <div className="hidden xl:max-2xl:block">
          <Segmented<Tab>
            value={tab === "transcript" ? "transcript" : "notes"}
            onChange={setTab}
            options={[
              { value: "notes", label: "Mis apuntes" },
              { value: "transcript", label: "Transcripción" },
            ]}
          />
        </div>
        <div className="mt-3 grid gap-4 2xl:mt-0 2xl:grid-cols-2">
          <NotesPanel
            video={video}
            clock={clock}
            onSeek={seek}
            className={cn(panelH, tab !== "notes" && "max-xl:hidden", tab === "transcript" && "xl:max-2xl:hidden")}
          />
          <TranscriptPanel
            video={video}
            transcript={transcript}
            loading={tLoading}
            clock={clock}
            onSeek={seek}
            onChange={setTranscript}
            className={cn(panelH, tab !== "transcript" && "max-2xl:hidden")}
          />
        </div>
      </div>

      {/* ------------------------------ AI panel ------------------------------ */}
      <AiPanel
        video={video}
        transcript={transcript}
        clock={clock}
        onSeek={seek}
        aiReady={status ? status.ai : null}
        className={cn(
          "h-[min(78dvh,720px)] xl:sticky xl:top-4 xl:col-start-2 xl:row-span-4 xl:row-start-1 xl:h-[calc(100dvh-2rem)]",
          mobileH,
          tab !== "ai" && "max-xl:hidden",
        )}
      />
    </div>
  );
}
