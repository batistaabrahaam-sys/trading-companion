"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Aperture, Eye, Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { timeAgo } from "@/lib/social/format";
import { useSignedUrl } from "@/lib/social/media";
import { usePeopleList } from "@/lib/social/people";
import {
  type Highlight,
  type Story,
  fetchAuthorStories,
  useAuthorStories,
  useCloseFriends,
  useHighlights,
  useStoryActions,
  useToggleCloseFriend,
} from "@/lib/social/stories";
import { Avatar } from "../avatar";
import { StoryComposer } from "./story-composer";
import { StoryTray } from "./story-tray";
import { type StoryGroup, StoryViewer } from "./story-viewer";

function Thumb({ s, onOpen }: { s: Story; onOpen: () => void }) {
  const url = useSignedUrl(s.media_kind === "image" ? s.media_path : null);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative aspect-[9/16] overflow-hidden rounded-xl border border-white/10 bg-gradient-to-br from-accent/20 to-orange/15 bg-cover bg-center text-left"
      style={{ backgroundImage: url ? `url("${url}")` : undefined }}
      aria-label={`Moment de ${timeAgo(s.created_at)}`}
      data-testid="my-story"
    >
      {s.media_kind === "video" ? (
        <span className="absolute top-1.5 left-1.5 rounded bg-black/55 px-1 text-[10px] text-white">
          Vídeo
        </span>
      ) : null}
      <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/70 to-transparent px-2 pt-6 pb-1.5 text-[10px] text-white">
        <span>{timeAgo(s.created_at)}</span>
        <span className="flex items-center gap-0.5">
          <Eye className="size-3" /> {s.view_count}
        </span>
      </span>
    </button>
  );
}

function HighlightItem({
  h,
  onDelete,
}: {
  h: Highlight;
  onDelete: () => void;
}) {
  const cover = useSignedUrl(h.cover_path);
  return (
    <li className="flex items-center gap-3">
      <span
        className="size-11 shrink-0 rounded-full border border-white/10 bg-gradient-to-br from-accent/30 to-orange/25 bg-cover bg-center"
        style={{ backgroundImage: cover ? `url("${cover}")` : undefined }}
      />
      <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
        {h.title}
      </span>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Eliminar destacada ${h.title}`}
        onClick={onDelete}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

function CloseFriends() {
  const { userId } = useSocial();
  const following = usePeopleList(userId, "following");
  const friends = useCloseFriends();
  const toggle = useToggleCloseFriend();
  const people = (following.data?.pages.flat() ?? [])
    .map((r) => r.person)
    .filter((p) => !!p);
  return (
    <section
      className="glass !rounded-2xl p-4"
      aria-label="Mejores amigos"
      data-testid="close-friends"
    >
      <h2 className="flex items-center gap-2 text-[14px] font-semibold">
        <Star className="size-4 text-emerald-400" /> Mejores amigos
      </h2>
      <p className="mt-1 text-[12px] text-muted">
        Elige entre las personas que sigues quién ve tus Moments de «Mejores
        amigos». Nadie sabe si está o no en tu lista.
      </p>
      <div className="mt-3">
        {following.isPending || friends.isPending ? (
          <Skeleton className="h-20" />
        ) : !people.length ? (
          <p className="text-[12px] text-muted">
            Cuando sigas a alguien, podrás añadirle aquí.
          </p>
        ) : (
          <ul className="max-h-80 space-y-1 overflow-y-auto pr-1">
            {people.map((p) => {
              const on = friends.data?.has(p.id) ?? false;
              return (
                <li key={p.id} className="flex items-center gap-3 py-1">
                  <Avatar profile={p} size={34} />
                  <span className="min-w-0 flex-1 truncate text-[13px]">
                    {p.display_name}{" "}
                    <span className="text-muted">@{p.username}</span>
                  </span>
                  <Button
                    size="sm"
                    variant={on ? "primary" : "outline"}
                    aria-pressed={on}
                    disabled={toggle.isPending}
                    onClick={() =>
                      toggle.mutate(
                        { id: p.id, add: !on },
                        { onError: (e) => toast.error(socialErrorMessage(e)) },
                      )
                    }
                  >
                    <Star /> {on ? "En la lista" : "Añadir"}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {following.hasNextPage ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2 w-full"
            onClick={() => void following.fetchNextPage()}
            disabled={following.isFetchingNextPage}
          >
            Cargar más
          </Button>
        ) : null}
      </div>
    </section>
  );
}

export function MomentsView() {
  const { userId, profile } = useSocial();
  const mine = useAuthorStories(userId);
  const highlights = useHighlights(userId);
  const { deleteHighlight } = useStoryActions();
  const [composer, setComposer] = useState(false);
  const [viewer, setViewer] = useState<{
    groups: StoryGroup[];
    story: number;
  } | null>(null);
  const [toDelete, setToDelete] = useState<Highlight | null>(null);

  return (
    <div className="space-y-4" data-testid="moments-view">
      <StoryTray size={64} />

      <section className="glass !rounded-2xl p-4" aria-label="Tus Moments">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[14px] font-semibold">
              <Aperture className="size-4 text-accent" /> Tus Moments activos
            </h2>
            <p className="text-[12px] text-muted">
              Desaparecen a las 24 horas, salvo los que guardes en destacadas.
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setComposer(true)}
            data-testid="moments-new"
          >
            <Plus /> Nuevo
          </Button>
        </div>
        <div className="mt-3">
          {mine.isPending ? (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              <Skeleton className="aspect-[9/16]" />
              <Skeleton className="aspect-[9/16]" />
            </div>
          ) : !mine.data?.length ? (
            <EmptyState
              compact
              icon={<Aperture />}
              title="No tienes Moments activos"
              description="Comparte tu preparación del día, una idea de estudio o tu zona de trabajo."
            />
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {mine.data.map((s, i) => (
                <Thumb
                  key={s.id}
                  s={s}
                  onOpen={() =>
                    setViewer({
                      groups: [
                        {
                          key: `a:${userId}`,
                          profile,
                          load: () => fetchAuthorStories(userId),
                        },
                      ],
                      story: i,
                    })
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="glass !rounded-2xl p-4" aria-label="Tus destacadas">
        <h2 className="text-[14px] font-semibold">Tus destacadas</h2>
        <p className="text-[12px] text-muted">
          Se ven en tu perfil. Añade Moments desde el menú «⋯» del visor.
        </p>
        <div className="mt-3">
          {highlights.isPending ? (
            <Skeleton className="h-12" />
          ) : !highlights.data?.length ? (
            <p className="text-[12px] text-muted">Aún no tienes destacadas.</p>
          ) : (
            <ul className="space-y-2">
              {highlights.data.map((h) => (
                <HighlightItem
                  key={h.id}
                  h={h}
                  onDelete={() => setToDelete(h)}
                />
              ))}
            </ul>
          )}
        </div>
      </section>

      <CloseFriends />

      <StoryComposer open={composer} onOpenChange={setComposer} />
      {viewer ? (
        <StoryViewer
          groups={viewer.groups}
          startStory={viewer.story}
          onClose={() => setViewer(null)}
        />
      ) : null}
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(v) => !v && setToDelete(null)}
        title={`¿Eliminar la destacada «${toDelete?.title ?? ""}»?`}
        description="Los Moments caducados que solo estaban aquí dejarán de verse."
        confirmLabel="Eliminar"
        danger
        onConfirm={() =>
          toDelete &&
          deleteHighlight.mutate(toDelete.id, {
            onSuccess: () => toast.success("Destacada eliminada"),
            onError: (e) => toast.error(socialErrorMessage(e)),
          })
        }
      />
    </div>
  );
}
