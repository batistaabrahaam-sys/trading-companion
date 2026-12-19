"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, FolderOpen, Globe2, Lock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { Menu } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { profileHref } from "@/lib/social/format";
import { useCollection, useCollectionActions } from "@/lib/social/profile";
import {
  useCollectionKnowledge,
  useConceptGraph,
} from "@/lib/social/knowledge";
import { EntryCard } from "../knowledge/knowledge-bits";
import { Avatar } from "../avatar";
import { PostList } from "../feed/post-list";

/** One collection: its posts, newest additions first. */
export function CollectionView({ id }: { id: string }) {
  const { userId } = useSocial();
  const router = useRouter();
  const q = useCollection(id);
  const { update, remove } = useCollectionActions();
  const [confirm, setConfirm] = useState(false);
  const knowledge = useCollectionKnowledge(id);
  const graph = useConceptGraph();
  const [now] = useState(Date.now);
  const entries = knowledge.data ?? [];

  if (q.isPending) return <Skeleton className="h-32" />;
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  const c = q.data;
  if (!c)
    return (
      <div className="glass">
        <EmptyState
          icon={<FolderOpen />}
          title="Esta colección no está disponible"
          description="Puede que sea privada o que se haya eliminado."
        />
      </div>
    );
  const own = c.owner_id === userId;

  return (
    <div className="space-y-4" data-testid="collection-view">
      <Button variant="ghost" size="sm" onClick={() => router.back()}>
        <ArrowLeft /> Volver
      </Button>
      <section className="glass !rounded-3xl p-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
              <span className="truncate">{c.title}</span>
              {c.is_public ? (
                <Globe2 className="size-4 text-muted" aria-label="Pública" />
              ) : (
                <Lock className="size-4 text-muted" aria-label="Privada" />
              )}
            </h1>
            {c.description ? (
              <p className="mt-1 text-[13px] text-muted">{c.description}</p>
            ) : null}
          </div>
          {own ? (
            <Menu
              items={[
                {
                  label: c.is_public ? "Hacer privada" : "Hacer pública",
                  icon: c.is_public ? <Lock /> : <Globe2 />,
                  onSelect: () =>
                    update.mutate(
                      { id: c.id, patch: { is_public: !c.is_public } },
                      {
                        onSuccess: () =>
                          toast.success(
                            c.is_public
                              ? "Ahora es privada"
                              : "Ahora es pública en tu perfil",
                          ),
                        onError: (e) => toast.error(socialErrorMessage(e)),
                      },
                    ),
                },
                {
                  label: "Eliminar colección",
                  icon: <Trash2 />,
                  danger: true,
                  onSelect: () => setConfirm(true),
                },
              ]}
            />
          ) : null}
        </div>
        {c.owner ? (
          <Link
            href={profileHref(c.owner.username)}
            className="mt-3 inline-flex items-center gap-2 text-[12px] text-muted hover:text-fg"
          >
            <Avatar profile={c.owner} size={22} /> {c.owner.display_name}
          </Link>
        ) : null}
        <p className="mt-2 text-[11px] text-muted">
          {c.item_count} {c.item_count === 1 ? "elemento" : "elementos"}
        </p>
      </section>
      {entries.length ? (
        <section className="space-y-2.5" data-testid="collection-knowledge">
          <h2 className="text-[13px] font-semibold text-muted">Knowledge</h2>
          <ul className="space-y-3">
            {entries.map((e) => (
              <EntryCard key={e.id} e={e} graph={graph.data} now={now} />
            ))}
          </ul>
          <h2 className="pt-1 text-[13px] font-semibold text-muted">
            Publicaciones
          </h2>
        </section>
      ) : null}
      <PostList
        key={c.id}
        feed={{ type: "collection", id: c.id }}
        empty={
          entries.length ? (
            <p className="px-1 text-[12.5px] text-muted">
              Sin publicaciones en esta colección.
            </p>
          ) : (
            <div className="glass">
              <EmptyState
                icon={<FolderOpen />}
                title="Colección vacía"
                description={
                  own
                    ? "Añade publicaciones o aportaciones de Knowledge desde su menú."
                    : undefined
                }
              />
            </div>
          )
        }
      />
      {own ? (
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          title="¿Eliminar esta colección?"
          description="Las publicaciones no se borran; solo la lista."
          confirmLabel="Eliminar"
          danger
          onConfirm={() =>
            remove.mutate(c.id, {
              onSuccess: () => {
                toast.success("Colección eliminada");
                router.replace("/app/social/profile");
              },
              onError: (e) => toast.error(socialErrorMessage(e)),
            })
          }
        />
      ) : null}
    </div>
  );
}
