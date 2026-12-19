"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Check,
  Clock,
  Loader2,
  Plus,
  Search,
  SearchX,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  PanelHeader,
  Skeleton,
} from "@/components/ui/panel";
import { useSocial } from "@/lib/social/account";
import {
  type Community,
  useCommunityActions,
  useDiscoverCommunities,
  useMyCommunities,
  useMyMemberships,
} from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import { compact } from "@/lib/social/format";
import { SOCIAL_TOPICS, topicLabel } from "@/lib/social/topics";
import { cn } from "@/lib/utils";
import { CommunityCover, RoleBadge, VisibilityBadge } from "./community-bits";
import { CommunityFormDialog } from "./community-form";

export function JoinButton({
  community,
  status,
  className,
}: {
  community: Pick<Community, "id" | "slug" | "visibility">;
  status: "active" | "pending" | "banned" | undefined;
  className?: string;
}) {
  const { join } = useCommunityActions(community);
  if (status === "active")
    return (
      <Button size="sm" variant="ghost" className={className} disabled>
        <Check /> Miembro
      </Button>
    );
  if (status === "pending")
    return (
      <Button
        size="sm"
        variant="ghost"
        className={className}
        disabled
        data-testid="join-pending"
      >
        <Clock /> Solicitado
      </Button>
    );
  if (status === "banned") return null;
  return (
    <Button
      size="sm"
      variant={community.visibility === "private" ? "outline" : "primary"}
      className={className}
      disabled={join.isPending}
      onClick={() => {
        join.mutate(undefined, {
          onSuccess: (s) =>
            toast.success(
              s === "pending"
                ? "Solicitud enviada. Un moderador la revisará."
                : "Te has unido a la comunidad",
            ),
          onError: (err) => toast.error(socialErrorMessage(err)),
        });
      }}
      data-testid="join-community"
    >
      {join.isPending ? <Loader2 className="animate-spin" /> : null}
      {community.visibility === "private" ? "Pedir acceso" : "Unirse"}
    </Button>
  );
}

function CommunityCard({
  c,
  status,
}: {
  c: Community;
  status: "active" | "pending" | "banned" | undefined;
}) {
  return (
    <li
      className="glass glass-lift relative flex h-full flex-col overflow-hidden !rounded-2xl p-0"
      data-testid="community-card"
    >
      <CommunityCover community={c} className="h-20" />
      <div className="flex flex-1 flex-col gap-1.5 p-3.5">
        <div className="flex items-start justify-between gap-2">
          {/* the link covers the whole card; the join button sits above it */}
          <Link
            href={`/app/social/communities/${c.slug}`}
            className="line-clamp-1 text-[14px] font-semibold after:absolute after:inset-0 after:content-['']"
          >
            {c.name}
          </Link>
          <VisibilityBadge visibility={c.visibility} />
        </div>
        <p className="text-[11.5px] text-muted">
          {topicLabel(c.category)} · {compact(c.member_count)}{" "}
          {c.member_count === 1 ? "miembro" : "miembros"}
        </p>
        {c.description ? (
          <p className="line-clamp-2 text-[12.5px] text-fg/80">
            {c.description}
          </p>
        ) : null}
        <div className="relative z-10 mt-auto flex justify-end pt-1.5">
          <JoinButton community={c} status={status} />
        </div>
      </div>
    </li>
  );
}

function MyCommunities() {
  const mine = useMyCommunities();
  if (mine.isPending)
    return (
      <div className="flex gap-2 overflow-hidden">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-14 w-48 shrink-0 rounded-2xl" />
        ))}
      </div>
    );
  if (mine.isError)
    return (
      <ErrorState
        message={socialErrorMessage(mine.error)}
        onRetry={() => void mine.refetch()}
      />
    );
  if (!mine.data.length)
    return (
      <p className="text-[12.5px] text-muted">
        Aún no estás en ninguna comunidad. Únete a una de abajo o crea la tuya.
      </p>
    );
  return (
    <ul
      className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1"
      data-testid="my-communities"
    >
      {mine.data.map((c) => (
        <li key={c.id} className="shrink-0">
          <Link
            href={`/app/social/communities/${c.slug}`}
            className="glass-inset flex w-56 items-center gap-2.5 rounded-2xl p-2 pr-3 transition hover:bg-white/[0.05]"
          >
            <CommunityCover
              community={c}
              className="size-10 shrink-0 rounded-xl"
            />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "truncate text-[13px]",
                    c.unread ? "font-semibold" : "font-medium",
                  )}
                >
                  {c.name}
                </span>
                {c.unread ? (
                  <span
                    className="size-2 shrink-0 rounded-full bg-accent"
                    aria-label="Mensajes nuevos"
                  />
                ) : null}
              </span>
              <span className="flex items-center gap-1.5 text-[11px] text-muted">
                {compact(c.member_count)} miembros{" "}
                <RoleBadge role={c.my_role} />
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Communities: yours with unread marks, then discover by name and category. */
export function CommunitiesView() {
  const { userId } = useSocial();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const list = useDiscoverCommunities(q, category);
  const memberships = useMyMemberships(userId);

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  const items = list.data?.pages.flat() ?? [];
  return (
    <div className="space-y-4" data-testid="communities">
      <GlassPanel level="subtle" className="space-y-3">
        <PanelHeader
          title="Tus comunidades"
          icon={<UsersRound />}
          action={
            <Button
              size="sm"
              variant="primary"
              onClick={() => setCreating(true)}
              data-testid="create-community"
            >
              <Plus /> Crear comunidad
            </Button>
          }
          className="mb-0"
        />
        <MyCommunities />
      </GlassPanel>

      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Buscar comunidades"
            aria-label="Buscar comunidades"
            className="pl-9"
            data-testid="community-search"
          />
        </div>
        <div
          className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
          role="group"
          aria-label="Categorías"
        >
          {[{ slug: null, label: "Todas" } as const, ...SOCIAL_TOPICS].map(
            (t) => (
              <button
                key={t.slug ?? "all"}
                type="button"
                aria-pressed={category === t.slug}
                onClick={() => setCategory(t.slug)}
                className={cn(
                  "h-8 shrink-0 rounded-full border px-3 text-[12px] font-medium transition",
                  category === t.slug
                    ? "border-accent/50 bg-accent/12 text-fg"
                    : "border-white/8 text-muted hover:bg-white/[0.05] hover:text-fg",
                )}
              >
                {t.label}
              </button>
            ),
          )}
        </div>

        {list.isPending ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48 rounded-2xl" />
            ))}
          </div>
        ) : list.isError ? (
          <ErrorState
            message={socialErrorMessage(list.error)}
            onRetry={() => void list.refetch()}
          />
        ) : !items.length ? (
          <div className="glass">
            <EmptyState
              icon={q || category ? <SearchX /> : <UsersRound />}
              title={
                q || category
                  ? "Ninguna comunidad coincide"
                  : "Todavía no hay comunidades"
              }
              description={
                q || category
                  ? "Prueba con otro nombre o categoría."
                  : "Sé la primera persona en crear una comunidad para aprender en grupo."
              }
              action={
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => setCreating(true)}
                >
                  <Plus /> Crear comunidad
                </Button>
              }
            />
          </div>
        ) : (
          <ul
            className="grid gap-3 sm:grid-cols-2"
            data-testid="discover-communities"
          >
            {items.map((c) => (
              <CommunityCard
                key={c.id}
                c={c}
                status={memberships.data?.get(c.id)}
              />
            ))}
          </ul>
        )}
        {list.hasNextPage ? (
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => void list.fetchNextPage()}
            disabled={list.isFetchingNextPage}
          >
            {list.isFetchingNextPage ? (
              <Loader2 className="animate-spin" />
            ) : null}
            Ver más
          </Button>
        ) : null}
      </section>

      <CommunityFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
