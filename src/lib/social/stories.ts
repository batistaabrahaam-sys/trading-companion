"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sb } from "./account";
import {
  MediaError,
  type UploadedMedia,
  removeSocialMedia,
  uploadSocialMedia,
} from "./media";
import type { SocialProfile } from "./types";

export type StoryAudience = "public" | "followers" | "close_friends";

export interface Story {
  id: string;
  author_id: string;
  media_path: string;
  media_kind: "image" | "video";
  width: number | null;
  height: number | null;
  duration: number | null;
  caption: string;
  audience: StoryAudience;
  view_count: number;
  hidden: boolean;
  created_at: string;
  expires_at: string;
}

export interface TrayEntry {
  author_id: string;
  latest: string;
  stories: number;
  unseen: boolean;
  profile: SocialProfile | null;
}

export interface Highlight {
  id: string;
  owner_id: string;
  title: string;
  cover_path: string | null;
  created_at: string;
}

export const storyKeys = {
  tray: ["social", "stories", "tray"] as const,
  author: (id: string) => ["social", "stories", "author", id] as const,
  highlights: (id: string) => ["social", "stories", "highlights", id] as const,
  highlight: (id: string) => ["social", "stories", "highlight", id] as const,
  viewers: (id: string) => ["social", "stories", "viewers", id] as const,
  closeFriends: ["social", "close-friends"] as const,
};

export async function profilesByIds(ids: string[]) {
  if (!ids.length) return new Map<string, SocialProfile>();
  const { data, error } = await sb()
    .from("social_profiles")
    .select("*")
    .in("id", ids);
  if (error) throw error;
  return new Map((data as SocialProfile[]).map((p) => [p.id, p]));
}

export function useStoryTray() {
  return useQuery({
    queryKey: storyKeys.tray,
    queryFn: async (): Promise<TrayEntry[]> => {
      const { data, error } = await sb().rpc("social_story_tray");
      if (error) throw error;
      const rows = (data ?? []) as Omit<TrayEntry, "profile">[];
      const people = await profilesByIds(rows.map((r) => r.author_id));
      return rows.map((r) => ({
        ...r,
        profile: people.get(r.author_id) ?? null,
      }));
    },
    staleTime: 60_000,
  });
}

/** Active Moments of one person, oldest first. */
export async function fetchAuthorStories(authorId: string) {
  const { data, error } = await sb()
    .from("social_stories")
    .select("*")
    .eq("author_id", authorId)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: true })
    .limit(30);
  if (error) throw error;
  return (data ?? []) as Story[];
}

export function useAuthorStories(authorId: string, enabled = true) {
  return useQuery({
    queryKey: storyKeys.author(authorId),
    enabled,
    queryFn: () => fetchAuthorStories(authorId),
  });
}

export function useHighlights(ownerId: string) {
  return useQuery({
    queryKey: storyKeys.highlights(ownerId),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_highlights")
        .select("*")
        .eq("owner_id", ownerId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Highlight[];
    },
  });
}

export async function fetchHighlightStories(highlightId: string) {
  const { data, error } = await sb()
    .from("social_highlight_items")
    .select("added_at, story:social_stories(*)")
    .eq("highlight_id", highlightId)
    .order("added_at", { ascending: true });
  if (error) throw error;
  return ((data ?? []) as unknown as { story: Story | null }[])
    .map((r) => r.story)
    .filter((s): s is Story => !!s);
}

export async function markStoryViewed(storyId: string) {
  await sb()
    .from("social_story_views")
    .upsert(
      { story_id: storyId },
      { onConflict: "story_id,viewer_id", ignoreDuplicates: true },
    );
}

/** One reaction per person and Moment: changing it updates the emoji (only that column is writable). */
export async function reactToStory(storyId: string, emoji: string) {
  const t = () => sb().from("social_story_reactions");
  const changed = await t()
    .update({ emoji })
    .eq("story_id", storyId)
    .select("story_id");
  if (changed.error) throw changed.error;
  if (changed.data.length) return;
  const { error } = await t().insert({ story_id: storyId, emoji });
  if (error) throw error;
}

export async function createStory(
  userId: string,
  file: File,
  caption: string,
  audience: StoryAudience,
) {
  let up: UploadedMedia | null = null;
  try {
    up = await uploadSocialMedia(`stories/${userId}`, file, ["image", "video"]);
    if (up.kind === "video" && (up.duration ?? 0) > 60)
      throw new MediaError(
        "Los vídeos de Moments pueden durar hasta 60 segundos.",
      );
    const { error } = await sb()
      .from("social_stories")
      .insert({
        media_path: up.path,
        media_kind: up.kind === "video" ? "video" : "image",
        width: up.width ?? null,
        height: up.height ?? null,
        duration: up.duration ?? null,
        caption,
        audience,
      });
    if (error) throw error;
  } catch (e) {
    if (up) await removeSocialMedia([up.path]);
    throw e;
  }
}

export function useStoryActions() {
  const qc = useQueryClient();
  const refresh = () =>
    void qc.invalidateQueries({ queryKey: ["social", "stories"] });
  const remove = useMutation({
    mutationFn: async (s: Story) => {
      const { error } = await sb()
        .from("social_stories")
        .delete()
        .eq("id", s.id);
      if (error) throw error;
      await removeSocialMedia([s.media_path]);
    },
    onSettled: refresh,
  });
  const addToHighlight = useMutation({
    mutationFn: async ({
      story,
      highlightId,
      newTitle,
    }: {
      story: Story;
      highlightId?: string;
      newTitle?: string;
    }) => {
      let id = highlightId;
      if (!id) {
        const { data, error } = await sb()
          .from("social_highlights")
          .insert({
            title: newTitle?.trim() || "Destacadas",
            cover_path: story.media_kind === "image" ? story.media_path : null,
          })
          .select("id")
          .single();
        if (error) throw error;
        id = data.id as string;
      }
      const { error } = await sb()
        .from("social_highlight_items")
        .insert({ highlight_id: id, story_id: story.id });
      if (error && error.code !== "23505") throw error;
    },
    onSettled: refresh,
  });
  const deleteHighlight = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_highlights")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: refresh,
  });
  return { remove, addToHighlight, deleteHighlight };
}

export interface Viewer {
  viewer_id: string;
  viewed_at: string;
  profile: SocialProfile | null;
  emoji: string | null;
}

export function useStoryViewers(
  storyId: string,
  authorId: string,
  enabled: boolean,
) {
  return useQuery({
    queryKey: storyKeys.viewers(storyId),
    enabled,
    queryFn: async (): Promise<Viewer[]> => {
      const c = sb();
      const [v, r] = await Promise.all([
        c
          .from("social_story_views")
          .select(
            "viewer_id, viewed_at, profile:social_profiles!social_story_views_viewer_id_fkey(*)",
          )
          .eq("story_id", storyId)
          .order("viewed_at", { ascending: false })
          .limit(200),
        c
          .from("social_story_reactions")
          .select("user_id, emoji")
          .eq("story_id", storyId),
      ]);
      if (v.error) throw v.error;
      const emoji = new Map(
        (r.data ?? []).map((x) => [x.user_id as string, x.emoji as string]),
      );
      return ((v.data ?? []) as unknown as Omit<Viewer, "emoji">[])
        .filter((x) => x.profile && x.viewer_id !== authorId)
        .map((x) => ({ ...x, emoji: emoji.get(x.viewer_id) ?? null }));
    },
  });
}

export function useCloseFriends() {
  return useQuery({
    queryKey: storyKeys.closeFriends,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_close_friends")
        .select("friend_id");
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.friend_id as string));
    },
  });
}

export function useToggleCloseFriend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, add }: { id: string; add: boolean }) => {
      const q = sb().from("social_close_friends");
      const { error } = add
        ? await q.insert({ friend_id: id })
        : await q.delete().eq("friend_id", id);
      if (error) throw error;
    },
    onSettled: () =>
      void qc.invalidateQueries({ queryKey: storyKeys.closeFriends }),
  });
}

export const STORY_EMOJIS = ["🔥", "👏", "💡", "😂", "😮", "❤️"] as const;
