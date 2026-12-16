"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, GraduationCap, Loader2, PlayCircle, Plus, Search, Trash2, Tv } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated } from "@/lib/store/hooks";
import { ApiError, fetchChannel } from "@/lib/knowledge/api";
import { getCachedLibrary } from "@/lib/knowledge/library";
import { addCreator, ensureDefaultCreator } from "@/lib/knowledge/state";
import { fmtTime } from "@/lib/knowledge/time";
import type { ChannelProfile, Library } from "@/lib/knowledge/types";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { EmptyState, GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import type { Creator } from "@/types/domain";
import { useKnowledgeStatus } from "./hooks";
import { Avatar, ChannelBanner, MissingKey, compact } from "./shared";

function AddCreatorDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<ChannelProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const creators = useCollection("creators");

  const lookup = async () => {
    if (!q.trim()) return;
    setBusy(true);
    setError(null);
    setFound(null);
    try {
      setFound(await fetchChannel(q.trim()));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo consultar YouTube.");
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    if (!found) return;
    if (creators.some((c) => c.channelId === found.id)) {
      toast.info(`${found.title} ya está en tu biblioteca`);
    } else {
      const c = addCreator(found.handle ?? found.id);
      useAppStore.getState().update("creators", c.id, {
        channelId: found.id,
        title: found.title,
        handle: found.handle,
        thumbnailUrl: found.avatarUrl,
      });
      toast.success(`${found.title} añadido`);
    }
    setQ("");
    setFound(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Añadir creador de YouTube"
        description="Pega la URL del canal, su @usuario o su ID. Los datos se leen de la API oficial de YouTube."
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void lookup();
          }}
        >
          <div className="flex gap-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="https://www.youtube.com/@canal o @canal"
              aria-label="Canal de YouTube"
              autoFocus
            />
            <Button type="submit" variant="outline" disabled={busy || !q.trim()}>
              {busy ? <Loader2 className="animate-spin" /> : <Search />} Buscar
            </Button>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
          {found && (
            <div className="glass-inset flex items-center gap-3 rounded-2xl p-3">
              <Avatar url={found.avatarUrl} name={found.title} className="size-12" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{found.title}</p>
                <p className="truncate text-xs text-muted">
                  {found.handle ?? found.id}
                  {found.videoCount != null && ` · ${found.videoCount} vídeos`}
                  {found.subscriberCount != null && ` · ${compact(found.subscriberCount)} suscriptores`}
                </p>
              </div>
              <Button variant="primary" onClick={confirm}>
                <Plus /> Añadir
              </Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CreatorCard({ creator, library, index }: { creator: Creator; library: Library | null | undefined; index: number }) {
  const states = useCollection("videoStates");
  const notes = useCollection("videoNotes");
  const ch = library?.channel;
  const name = ch?.title ?? creator.title ?? creator.handle ?? creator.input;
  const cid = ch?.id ?? creator.channelId;
  const watched = cid ? states.filter((s) => s.channelId === cid && s.watched).length : 0;
  const noteCount = cid ? notes.filter((n) => n.channelId === cid).length : 0;
  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="glass group relative overflow-hidden !p-0"
    >
      <Link href={`/app/knowledge/c/${creator.id}`} className="block outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
        <ChannelBanner url={ch?.bannerUrl ?? null} className="h-28" />
        <div className="relative -mt-9 flex items-end gap-3 px-4">
          <Avatar url={ch?.avatarUrl ?? creator.thumbnailUrl} name={name} className="size-16 border-2 border-bg shadow-lg" />
          <div className="min-w-0 pb-1">
            <h3 className="truncate font-display text-base font-semibold">{name}</h3>
            <p className="truncate text-xs text-muted">{ch?.handle ?? creator.handle ?? creator.input}</p>
          </div>
        </div>
        <dl className="grid grid-cols-3 gap-2 p-4 text-center">
          {[
            ["Vídeos", library ? String(library.videos.length) : "—"],
            ["Vistos", String(watched)],
            ["Apuntes", String(noteCount)],
          ].map(([k, v]) => (
            <div key={k} className="glass-inset rounded-xl py-2">
              <dd className="font-display text-lg font-semibold tabular-nums">{v}</dd>
              <dt className="text-[11px] text-muted">{k}</dt>
            </div>
          ))}
        </dl>
        <p className="flex items-center justify-between border-t border-white/6 px-4 py-3 text-xs text-muted">
          {library ? "Abrir biblioteca" : "Importar biblioteca"}
          <ArrowRight className="size-4 transition group-hover:translate-x-0.5 group-hover:text-fg" />
        </p>
      </Link>
      <button
        type="button"
        aria-label={`Quitar ${name} de la biblioteca`}
        onClick={() => {
          useAppStore.getState().remove("creators", creator.id);
          toast(`${name} quitado`, {
            action: {
              label: "Deshacer",
              onClick: () => useAppStore.getState().restore("creators", creator.id),
            },
          });
        }}
        className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-black/50 text-white/80 opacity-0 backdrop-blur transition group-hover:opacity-100 hover:text-danger focus-visible:opacity-100 max-md:opacity-100"
      >
        <Trash2 className="size-3.5" />
      </button>
    </motion.article>
  );
}

function ContinueWatching() {
  const states = useCollection("videoStates");
  const list = useMemo(
    () =>
      states
        .filter((s) => s.lastWatchedAt && !s.watched && s.progressSec > 5)
        .sort((a, b) => (b.lastWatchedAt ?? "").localeCompare(a.lastWatchedAt ?? ""))
        .slice(0, 4),
    [states],
  );
  if (!list.length) return null;
  return (
    <GlassPanel className="mb-5">
      <PanelHeader title="Seguir viendo" icon={<PlayCircle />} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {list.map((s) => (
          <Link
            key={s.id}
            href={`/app/knowledge/v/${s.videoId}`}
            className="glass-inset group flex items-center gap-3 rounded-2xl p-2.5 hover:border-accent/30"
          >
            {/* official thumbnail served by YouTube for this video id */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`https://i.ytimg.com/vi/${s.videoId}/mqdefault.jpg`}
              alt=""
              referrerPolicy="no-referrer"
              className="aspect-video w-24 shrink-0 rounded-lg object-cover"
            />
            <div className="min-w-0">
              <p className="line-clamp-2 text-xs font-medium">{s.videoTitle}</p>
              <p className="mt-1 text-[11px] text-muted tabular-nums">
                {fmtTime(s.progressSec)} / {fmtTime(s.durationSec)}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </GlassPanel>
  );
}

export function KnowledgeHome() {
  const hydrated = useHydrated();
  const creators = useCollection("creators");
  const status = useKnowledgeStatus();
  const [adding, setAdding] = useState(false);
  const [libs, setLibs] = useState<Record<string, Library | null>>({});

  useEffect(() => {
    if (hydrated) ensureDefaultCreator();
  }, [hydrated]);

  const key = creators.map((c) => `${c.id}:${c.channelId}`).join(",");
  useEffect(() => {
    let live = true;
    void Promise.all(
      creators.map(async (c) => [c.id, c.channelId ? ((await getCachedLibrary(c.channelId).catch(() => undefined)) ?? null) : null] as const),
    ).then((pairs) => live && setLibs(Object.fromEntries(pairs)));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!hydrated) return <PageSkeleton />;
  const sorted = [...creators].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  return (
    <div>
      <PageHeader
        eyebrow="ICT Knowledge Engine"
        title="Biblioteca de aprendizaje"
        description="Vídeos originales de creadores de YouTube con apuntes por minuto y un tutor de IA que responde con la transcripción real de cada vídeo."
        actions={
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus /> Añadir creador
          </Button>
        }
      />
      {status && !status.youtube && (
        <div className="mb-5">
          <MissingKey name="YOUTUBE_API_KEY" what="Sin la clave de la YouTube Data API v3 no se pueden leer los perfiles ni los vídeos." />
        </div>
      )}
      <ContinueWatching />
      {sorted.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
          {sorted.map((c, i) => (
            <CreatorCard key={c.id} creator={c} library={libs[c.id]} index={i} />
          ))}
        </div>
      ) : (
        <GlassPanel>
          <EmptyState
            icon={<GraduationCap />}
            title="Sin creadores"
            description="Añade un canal de YouTube para importar todos sus vídeos públicos."
            action={
              <Button variant="outline" onClick={() => setAdding(true)}>
                <Tv /> Añadir creador
              </Button>
            }
          />
        </GlassPanel>
      )}
      <AddCreatorDialog open={adding} onOpenChange={setAdding} />
    </div>
  );
}
