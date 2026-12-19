"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Activity, UserPlus, UsersRound } from "lucide-react";
import { GlassPanel, PanelHeader, Skeleton } from "@/components/ui/panel";
import { sb, useSocial } from "@/lib/social/account";
import { useSuggestedCommunities } from "@/lib/social/communities";
import { compact } from "@/lib/social/format";
import { topicLabel } from "@/lib/social/topics";
import { useSuggestedPeople } from "@/lib/social/people";
import { notificationText } from "@/lib/social/notifications";
import { timeAgo } from "@/lib/social/format";
import type { SocialNotification, SocialProfile } from "@/lib/social/types";
import { Avatar, NameLine } from "./avatar";
import { FollowButton } from "./follow-button";
import { TrendsCard } from "./trends";
import { CommunityCover } from "./communities/community-bits";
import { JoinButton } from "./communities/communities-view";
import { cn } from "@/lib/utils";

/** Desktop right panel: trends, recommended communities, who to follow and activity. */
export function SocialAside({ className }: { className?: string }) {
  return (
    <aside className={cn("sticky top-4 h-fit space-y-4", className)}>
      <TrendsCard />
      <SuggestedCommunities />
      <WhoToFollow />
      <RecentActivity />
    </aside>
  );
}

export function WhoToFollow({ limit = 4 }: { limit?: number }) {
  const q = useSuggestedPeople(limit);
  if (q.isSuccess && q.data.length === 0) return null;
  return (
    <GlassPanel level="subtle" className="p-4">
      <PanelHeader title="A quién seguir" icon={<UserPlus />} />
      <ul className="space-y-3">
        {q.isPending &&
          Array.from({ length: 3 }).map((_, i) => (
            <li key={i}>
              <Skeleton className="h-9 rounded-xl" />
            </li>
          ))}
        {q.data?.map((p) => (
          <li key={p.id} className="flex items-center gap-2.5">
            <Avatar profile={p} size={36} link />
            <NameLine profile={p} className="flex-1" />
            <FollowButton id={p.id} className="min-w-0 px-2.5" />
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}

export function SuggestedCommunities({ limit = 3 }: { limit?: number }) {
  const { userId } = useSocial();
  const q = useSuggestedCommunities(userId, limit);
  if (q.isError || (!q.isPending && q.data.length === 0)) return null;
  return (
    <GlassPanel level="subtle" className="p-4">
      <PanelHeader
        title="Comunidades recomendadas"
        icon={<UsersRound />}
        action={
          <Link
            href="/app/social/communities"
            className="text-xs text-accent hover:underline"
          >
            Ver todas
          </Link>
        }
      />
      <ul className="space-y-3" data-testid="suggested-communities">
        {q.isPending &&
          Array.from({ length: 2 }).map((_, i) => (
            <li key={i}>
              <Skeleton className="h-10 rounded-xl" />
            </li>
          ))}
        {q.data.map((c) => (
          <li key={c.id} className="flex items-center gap-2.5">
            <CommunityCover
              community={c}
              className="size-9 shrink-0 rounded-xl"
            />
            <Link
              href={`/app/social/communities/${c.slug}`}
              className="min-w-0 flex-1 leading-tight"
            >
              <span className="block truncate text-[13px] font-medium hover:underline">
                {c.name}
              </span>
              <span className="block truncate text-[11px] text-muted">
                {topicLabel(c.category)} · {compact(c.member_count)} miembros
              </span>
            </Link>
            <JoinButton community={c} status={undefined} className="px-2.5" />
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}

type WithActor = SocialNotification & { actor: SocialProfile | null };

function RecentActivity() {
  const q = useQuery({
    queryKey: ["social", "notifications", "recent"],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_notifications")
        .select(
          "*, actor:social_profiles!social_notifications_actor_id_fkey(*)",
        )
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as WithActor[];
    },
  });
  return (
    <GlassPanel level="subtle" className="p-4">
      <PanelHeader
        title="Actividad"
        icon={<Activity />}
        action={
          <Link
            href="/app/social/notifications"
            className="text-xs text-accent hover:underline"
          >
            Ver todo
          </Link>
        }
      />
      {q.isPending ? (
        <Skeleton className="h-16 rounded-xl" />
      ) : !q.data?.length ? (
        <p className="text-xs text-muted">
          Aquí verás quién te sigue, comenta o reacciona a lo que compartes.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {q.data.map((n) => (
            <li key={n.id} className="flex items-start gap-2.5 text-[12.5px]">
              <Avatar profile={n.actor} size={28} />
              <p className="min-w-0 flex-1 leading-snug text-fg/85">
                <span className="font-semibold text-fg">
                  {n.actor?.display_name ?? "Social Hub"}
                </span>{" "}
                {notificationText(n.type)}
                <span className="ml-1 text-muted">
                  · {timeAgo(n.created_at)}
                </span>
              </p>
              {!n.read_at && (
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
              )}
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}
