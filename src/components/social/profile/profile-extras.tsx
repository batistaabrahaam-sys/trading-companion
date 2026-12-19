"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Award, UsersRound } from "lucide-react";
import { sb } from "@/lib/social/account";
import { useBadges } from "@/lib/social/challenges";
import type { Community } from "@/lib/social/communities";
import type { SocialProfile } from "@/lib/social/types";
import { BadgeChip } from "../challenges/challenge-bits";
import { CommunityCover } from "../communities/community-bits";

type Mini = Pick<
  Community,
  "id" | "slug" | "name" | "cover_path" | "visibility"
>;

/** Communities a person belongs to, as far as the viewer may see (public ones, or shared). */
function useProfileCommunities(userId: string) {
  return useQuery({
    queryKey: ["social", "profile-communities", userId],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_community_members")
        .select(
          "role, community:social_communities!social_community_members_community_id_fkey(id, slug, name, cover_path, visibility)",
        )
        .eq("user_id", userId)
        .eq("status", "active")
        .order("joined_at", { ascending: false })
        .limit(12);
      if (error) throw error;
      return ((data ?? []) as unknown as { community: Mini | null }[])
        .map((r) => r.community)
        .filter(Boolean) as Mini[];
    },
  });
}

/** Badges and communities under the profile header. Hidden when there is nothing to show. */
export function ProfileExtras({ p }: { p: SocialProfile }) {
  const badges = useBadges(p.id);
  const communities = useProfileCommunities(p.id);
  const b = badges.data ?? [];
  const c = communities.data ?? [];
  if (!b.length && !c.length) return null;
  return (
    <section
      className="glass space-y-3 !rounded-3xl p-4"
      data-testid="profile-extras"
    >
      {b.length ? (
        <div>
          <h2 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <Award className="size-3.5" /> Insignias
          </h2>
          <div
            className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5"
            data-testid="profile-badges"
          >
            {b.map((x) => (
              <BadgeChip key={x.id} b={x} />
            ))}
          </div>
        </div>
      ) : null}
      {c.length ? (
        <div>
          <h2 className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <UsersRound className="size-3.5" /> Comunidades
          </h2>
          <div
            className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-0.5"
            data-testid="profile-communities"
          >
            {c.map((x) => (
              <Link
                key={x.id}
                href={`/app/social/communities/${x.slug}`}
                className="flex max-w-[13rem] shrink-0 items-center gap-2 rounded-2xl border border-white/8 bg-white/[0.03] py-1.5 pr-3 pl-1.5 hover:border-accent/30"
              >
                <CommunityCover
                  community={x}
                  className="size-7 shrink-0 rounded-full"
                />
                <span className="truncate text-[12px] font-medium">
                  {x.name}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
