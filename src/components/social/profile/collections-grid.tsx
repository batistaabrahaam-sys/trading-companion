"use client";

import Link from "next/link";
import { FolderOpen, Globe2, Lock } from "lucide-react";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { useCollections } from "@/lib/social/profile";
import type { SocialProfile } from "@/lib/social/types";

/** Collections of a profile: all of yours, only the public ones of other people. */
export function CollectionsGrid({ owner }: { owner: SocialProfile }) {
  const { userId } = useSocial();
  const q = useCollections(owner.id);
  const own = owner.id === userId;
  if (q.isPending)
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  if (!q.data.length)
    return (
      <div className="glass">
        <EmptyState
          icon={<FolderOpen />}
          title={
            own ? "Aún no tienes colecciones" : "No hay colecciones públicas"
          }
          description={
            own
              ? "Desde el menú de una publicación, elige «Añadir a una colección» para crear la primera."
              : undefined
          }
        />
      </div>
    );
  return (
    <ul className="grid gap-3 sm:grid-cols-2" data-testid="collections-grid">
      {q.data.map((c) => (
        <li key={c.id}>
          <Link
            href={`/app/social/c/${c.id}`}
            className="glass glass-lift block h-full !rounded-2xl p-4"
          >
            <p className="flex items-center gap-2 text-[14px] font-semibold">
              <span className="truncate">{c.title}</span>
              {c.is_public ? (
                <Globe2
                  className="size-3.5 shrink-0 text-muted"
                  aria-label="Pública"
                />
              ) : (
                <Lock
                  className="size-3.5 shrink-0 text-muted"
                  aria-label="Privada"
                />
              )}
            </p>
            {c.description ? (
              <p className="mt-1 line-clamp-2 text-[12px] text-muted">
                {c.description}
              </p>
            ) : null}
            <p className="mt-2 text-[11px] text-muted">
              {c.item_count} {c.item_count === 1 ? "elemento" : "elementos"}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
