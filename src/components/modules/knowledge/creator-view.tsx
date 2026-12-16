"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, Loader2, RefreshCw, Search, Video } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { CATEGORIES, classify } from "@/lib/knowledge/categories";
import { patchVideoState, useVideoStates } from "@/lib/knowledge/state";
import { norm } from "@/lib/knowledge/text";
import type { VideoItem } from "@/lib/knowledge/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, GlassPanel, PageSkeleton, Skeleton } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { useKnowledgeStatus, useLibrary, useTranscriptIds } from "./hooks";
import { Avatar, ChannelBanner, MissingKey, Notice, compact } from "./shared";
import { VideoCard } from "./video-card";

const PAGE = 48;
type Sort = "new" | "old";
type Quick = "all" | "fav" | "transcript" | "unwatched";

const ago = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  if (m < 1440) return `hace ${Math.round(m / 60)} h`;
  return `hace ${Math.round(m / 1440)} d`;
};

export function CreatorView({ id }: { id: string }) {
  const hydrated = useHydrated();
  const creator = useAppStore((s) => s.creators[id]);
  const status = useKnowledgeStatus();
  const { library, loaded, syncing, progress, error, refresh } = useLibrary(creator && !creator.deletedAt ? creator : null);
  const states = useVideoStates();
  const transcripts = useTranscriptIds();
  const [q, setQ] = useState("");
  const dq = useDeferredValue(q);
  const [sort, setSort] = useState<Sort>("new");
  const [quick, setQuick] = useState<Quick>("all");
  const [cat, setCat] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const [descOpen, setDescOpen] = useState(false);
  const autoSynced = useRef(false);

  // first visit: nothing cached yet -> import automatically
  useEffect(() => {
    if (!loaded || library || syncing || autoSynced.current || !creator || status?.youtube === false) return;
    autoSynced.current = true;
    void refresh();
  }, [loaded, library, syncing, creator, refresh, status]);

  const cats = useMemo(() => {
    const m = new Map<string, string[]>();
    library?.videos.forEach((v) => m.set(v.id, states.get(v.id)?.categories ?? classify(v.title, v.description)));
    return m;
  }, [library, states]);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    cats.forEach((list) => list.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1)));
    return c;
  }, [cats]);

  const list = useMemo(() => {
    if (!library) return [];
    const nq = norm(dq);
    const words = nq ? nq.split(" ") : [];
    const out = library.videos.filter((v) => {
      if (cat && !cats.get(v.id)?.includes(cat)) return false;
      const st = states.get(v.id);
      if (quick === "fav" && !st?.favorite) return false;
      if (quick === "unwatched" && st?.watched) return false;
      if (quick === "transcript" && !transcripts.has(v.id)) return false;
      if (!words.length) return true;
      const hay = norm(`${v.title} ${v.description}`);
      return words.every((w) => hay.includes(w));
    });
    return sort === "new" ? out : [...out].reverse();
  }, [library, dq, cat, cats, quick, states, transcripts, sort]);

  if (!hydrated) return <PageSkeleton />;
  if (!creator || creator.deletedAt) {
    return (
      <GlassPanel>
        <EmptyState
          icon={<Video />}
          title="Creador no encontrado"
          description="Puede que lo hayas quitado de tu biblioteca."
          action={
            <Link href="/app/knowledge" className="text-xs text-accent hover:underline">
              Volver a ICT Knowledge
            </Link>
          }
        />
      </GlassPanel>
    );
  }

  const ch = library?.channel;
  const name = ch?.title ?? creator.title ?? creator.handle ?? creator.input;
  const toggleFav = (v: VideoItem) => patchVideoState(v, { favorite: !states.get(v.id)?.favorite });

  return (
    <div>
      <Link href="/app/knowledge" className="mb-3 inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
        <ArrowLeft className="size-3.5" /> ICT Knowledge
      </Link>

      {/* ------------------------------ profile ------------------------------ */}
      <section className="glass mb-5 overflow-hidden !p-0" aria-label={`Perfil de ${name}`}>
        <ChannelBanner url={ch?.bannerUrl ?? null} className="h-32 sm:h-44 lg:h-52" />
        <div className="relative -mt-12 flex flex-col gap-4 px-4 pb-5 sm:-mt-14 sm:flex-row sm:items-end sm:px-6">
          <Avatar url={ch?.avatarUrl ?? creator.thumbnailUrl} name={name} className="size-24 shrink-0 border-4 border-bg shadow-xl sm:size-28" />
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-2xl font-semibold tracking-tight sm:text-3xl">{name}</h1>
            <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
              <span>{ch?.handle ?? creator.handle ?? creator.input}</span>
              {ch?.subscriberCount != null && <span>{compact(ch.subscriberCount)} suscriptores</span>}
              {ch?.videoCount != null && <span>{ch.videoCount} vídeos</span>}
            </p>
          </div>
          {ch && (
            <Button asChild variant="outline" size="sm">
              <a href={ch.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Ver canal en YouTube
              </a>
            </Button>
          )}
        </div>
        {ch?.description && (
          <div className="border-t border-white/6 px-4 py-4 sm:px-6">
            <p className={cn("text-sm leading-relaxed whitespace-pre-line text-muted", !descOpen && "line-clamp-3")}>{ch.description}</p>
            {ch.description.length > 220 && (
              <button type="button" onClick={() => setDescOpen((v) => !v)} className="mt-1 text-xs font-medium text-accent hover:underline">
                {descOpen ? "Ver menos" : "Ver más"}
              </button>
            )}
          </div>
        )}
      </section>

      {status?.youtube === false && (
        <div className="mb-4">
          <MissingKey name="YOUTUBE_API_KEY" what="No se puede importar ni actualizar la biblioteca." />
        </div>
      )}

      {/* ------------------------------- sync bar ------------------------------ */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted" aria-live="polite">
          {syncing ? (
            <span className="inline-flex items-center gap-2">
              <Loader2 className="size-4 animate-spin text-accent" />
              Importando vídeos… {progress?.loaded ?? 0}
              {progress?.total != null && ` de ~${progress.total}`} (página {progress?.page ?? 0})
            </span>
          ) : library ? (
            <>
              <span className="font-medium text-fg">{library.videos.length} vídeos públicos</span> · actualizada {ago(library.fetchedAt)}
              {!library.complete && " · importación incompleta"}
              {library.skipped > 0 && ` · ${library.skipped} no disponibles (privados o eliminados) omitidos`}
            </>
          ) : (
            "Biblioteca sin importar"
          )}
        </p>
        <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={syncing || status?.youtube === false}>
          <RefreshCw className={cn(syncing && "animate-spin")} /> Actualizar biblioteca
        </Button>
      </div>
      {error && (
        <div className="mb-4">
          <ErrorState message={error} onRetry={() => void refresh()} />
        </div>
      )}

      {/* ------------------------------- filters ------------------------------- */}
      {library && (
        <div className="mb-4 space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
              <Input
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setLimit(PAGE);
                }}
                placeholder="Buscar por título o descripción…"
                className="pl-9"
                aria-label="Buscar vídeos"
              />
            </div>
            <Segmented<Sort>
              className="shrink-0 [&_button]:whitespace-nowrap"
              value={sort}
              onChange={setSort}
              options={[
                { value: "new", label: "Más recientes" },
                { value: "old", label: "Más antiguos" },
              ]}
            />
          </div>
          <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1">
            <Segmented<Quick>
              className="shrink-0 [&_button]:whitespace-nowrap"
              size="sm"
              value={quick}
              onChange={(v) => {
                setQuick(v);
                setLimit(PAGE);
              }}
              options={[
                { value: "all", label: "Todos" },
                { value: "fav", label: "Favoritos" },
                { value: "unwatched", label: "Sin ver" },
                { value: "transcript", label: "Con transcripción" },
              ]}
            />
          </div>
          <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Categorías">
            {[{ id: null as string | null, label: "Todas las categorías" }, ...CATEGORIES.filter((c) => counts.get(c.id))].map((c) => {
              const active = cat === c.id;
              return (
                <button
                  key={c.id ?? "all"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setCat(c.id);
                    setLimit(PAGE);
                  }}
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1 text-xs transition",
                    active ? "border-accent/50 bg-accent/15 text-fg" : "border-white/8 bg-white/[0.03] text-muted hover:text-fg",
                  )}
                >
                  {c.label}
                  {c.id && <span className="ml-1.5 text-[10px] opacity-70 tabular-nums">{counts.get(c.id)}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* --------------------------------- grid -------------------------------- */}
      {!library && (syncing || !loaded) ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-64 rounded-[var(--radius)]" />
          ))}
        </div>
      ) : library && list.length ? (
        <>
          <p className="mb-2 text-xs text-muted">
            {list.length === library.videos.length ? `${list.length} vídeos` : `${list.length} de ${library.videos.length} vídeos`}
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 [&>*]:min-w-0">
            {list.slice(0, limit).map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                state={states.get(v.id)}
                categories={cats.get(v.id) ?? []}
                hasTranscript={transcripts.has(v.id)}
                onFavorite={() => toggleFav(v)}
              />
            ))}
          </div>
          {list.length > limit && (
            <div className="mt-5 flex justify-center">
              <Button variant="outline" onClick={() => setLimit((l) => l + PAGE)}>
                Mostrar más ({list.length - limit} restantes)
              </Button>
            </div>
          )}
        </>
      ) : library ? (
        <GlassPanel>
          <EmptyState icon={<Search />} title="Sin resultados" description="Prueba con otra búsqueda o quita los filtros." />
        </GlassPanel>
      ) : (
        !error && status?.youtube !== false && <Notice tone="info" title="Preparando la biblioteca…" />
      )}
    </div>
  );
}
