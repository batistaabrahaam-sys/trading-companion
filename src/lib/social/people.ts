"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { sb } from "./account";
import type {
  ReportReason,
  ReportTarget,
  SocialFollow,
  SocialProfile,
} from "./types";

const PAGE = 30;

export const peopleKeys = {
  byName: (u: string) => ["social", "profile", "name", u] as const,
  follow: (me: string, other: string) =>
    ["social", "follow", me, other] as const,
  list: (id: string, kind: "followers" | "following") =>
    ["social", "people", id, kind] as const,
  requests: ["social", "follow-requests"] as const,
  blocked: ["social", "blocked"] as const,
  muted: ["social", "muted"] as const,
  suggested: ["social", "suggested"] as const,
};

export function useProfileByUsername(username: string) {
  return useQuery({
    queryKey: peopleKeys.byName(username),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_profiles")
        .select("*")
        .eq("username", username.toLowerCase())
        .maybeSingle();
      if (error) throw error;
      return (data as SocialProfile | null) ?? null;
    },
  });
}

export interface Relationship {
  /** my follow of them */
  following: "none" | "pending" | "accepted";
  /** their follow of me */
  followsMe: boolean;
  blocked: boolean;
  muted: boolean;
}

export function useRelationship(me: string, other: string | undefined) {
  return useQuery({
    queryKey: peopleKeys.follow(me, other ?? ""),
    enabled: !!other && other !== me,
    queryFn: async (): Promise<Relationship> => {
      const c = sb();
      const [a, b, k, m] = await Promise.all([
        c
          .from("social_follows")
          .select("status")
          .eq("follower_id", me)
          .eq("followee_id", other!)
          .maybeSingle(),
        c
          .from("social_follows")
          .select("status")
          .eq("follower_id", other!)
          .eq("followee_id", me)
          .eq("status", "accepted")
          .maybeSingle(),
        c
          .from("social_blocks")
          .select("blocked_id")
          .eq("blocker_id", me)
          .eq("blocked_id", other!)
          .maybeSingle(),
        c
          .from("social_mutes")
          .select("muted_id")
          .eq("muter_id", me)
          .eq("muted_id", other!)
          .maybeSingle(),
      ]);
      const err = a.error ?? b.error ?? k.error ?? m.error;
      if (err) throw err;
      return {
        following: (a.data?.status as Relationship["following"]) ?? "none",
        followsMe: !!b.data,
        blocked: !!k.data,
        muted: !!m.data,
      };
    },
  });
}

function useInvalidatePeople() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["social"] });
}

export function useFollow(me: string) {
  const done = useInvalidatePeople();
  return useMutation({
    mutationFn: async ({ id, follow }: { id: string; follow: boolean }) => {
      const c = sb();
      const { error } = follow
        ? await c
            .from("social_follows")
            .insert({ follower_id: me, followee_id: id })
        : await c
            .from("social_follows")
            .delete()
            .eq("follower_id", me)
            .eq("followee_id", id);
      if (error) throw error;
    },
    onSettled: done,
  });
}

export function useAnswerRequest(me: string) {
  const done = useInvalidatePeople();
  return useMutation({
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
      const q = sb().from("social_follows");
      const { error } = accept
        ? await q
            .update({ status: "accepted" })
            .eq("follower_id", id)
            .eq("followee_id", me)
        : await q.delete().eq("follower_id", id).eq("followee_id", me);
      if (error) throw error;
    },
    onSettled: done,
  });
}

export function useRemoveFollower(me: string) {
  const done = useInvalidatePeople();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_follows")
        .delete()
        .eq("follower_id", id)
        .eq("followee_id", me);
      if (error) throw error;
    },
    onSettled: done,
  });
}

export function useBlock(me: string) {
  const done = useInvalidatePeople();
  return useMutation({
    mutationFn: async ({ id, block }: { id: string; block: boolean }) => {
      const q = sb().from("social_blocks");
      const { error } = block
        ? await q.insert({ blocker_id: me, blocked_id: id })
        : await q.delete().eq("blocker_id", me).eq("blocked_id", id);
      if (error) throw error;
    },
    onSettled: done,
  });
}

export function useMute(me: string) {
  const done = useInvalidatePeople();
  return useMutation({
    mutationFn: async ({ id, mute }: { id: string; mute: boolean }) => {
      const q = sb().from("social_mutes");
      const { error } = mute
        ? await q.insert({ muter_id: me, muted_id: id })
        : await q.delete().eq("muter_id", me).eq("muted_id", id);
      if (error) throw error;
    },
    onSettled: done,
  });
}

type Embedded = SocialFollow & { person: SocialProfile | null };

/** Followers or following of a profile, 30 at a time. */
export function usePeopleList(
  id: string,
  kind: "followers" | "following",
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: peopleKeys.list(id, kind),
    enabled,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const col = kind === "followers" ? "followee_id" : "follower_id";
      const fk =
        kind === "followers"
          ? "social_follows_follower_id_fkey"
          : "social_follows_followee_id_fkey";
      let q = sb()
        .from("social_follows")
        .select(`*, person:social_profiles!${fk}(*)`)
        .eq(col, id)
        .eq("status", "accepted")
        .order("created_at", { ascending: false })
        .limit(PAGE);
      if (pageParam) q = q.lt("created_at", pageParam);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as Embedded[];
    },
    getNextPageParam: (last) =>
      last.length === PAGE ? last[last.length - 1].created_at : null,
  });
}

export function useFollowRequests(me: string) {
  return useQuery({
    queryKey: peopleKeys.requests,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_follows")
        .select("*, person:social_profiles!social_follows_follower_id_fkey(*)")
        .eq("followee_id", me)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as Embedded[];
    },
  });
}

export function useBlockedPeople(kind: "blocked" | "muted") {
  return useQuery({
    queryKey: kind === "blocked" ? peopleKeys.blocked : peopleKeys.muted,
    queryFn: async () => {
      const c = sb();
      const { data, error } =
        kind === "blocked"
          ? await c
              .from("social_blocks")
              .select(
                "created_at, person:social_profiles!social_blocks_blocked_id_fkey(*)",
              )
              .order("created_at", { ascending: false })
          : await c
              .from("social_mutes")
              .select(
                "created_at, person:social_profiles!social_mutes_muted_id_fkey(*)",
              )
              .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as {
        created_at: string;
        person: SocialProfile | null;
      }[];
    },
  });
}

export function useSuggestedPeople(lim = 5) {
  return useQuery({
    queryKey: [...peopleKeys.suggested, lim],
    queryFn: async () => {
      const { data, error } = await sb().rpc("social_suggested_people", {
        lim,
      });
      if (error) throw error;
      return (data ?? []) as SocialProfile[];
    },
    staleTime: 5 * 60_000,
  });
}

export function useSearchPeople(q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: ["social", "search-people", term],
    enabled: term.length >= 2,
    queryFn: async () => {
      const { data, error } = await sb().rpc("social_search_people", {
        q: term,
        lim: 20,
      });
      if (error) throw error;
      return (data ?? []) as SocialProfile[];
    },
  });
}

export async function sendReport(input: {
  target_type: ReportTarget;
  target_id: string;
  reason: ReportReason;
  details: string;
  community_id?: string | null;
}) {
  const { error } = await sb().from("social_reports").insert(input);
  if (error) throw error;
}
