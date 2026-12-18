"use client";

import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { sb } from "./account";
import type { UploadedMedia } from "./media";
import type { SocialProfile } from "./types";

export type PostKind = "post" | "question" | "poll" | "resource";

export interface PostMedia {
  path: string;
  kind: "image" | "video";
  mime?: string;
  w?: number;
  h?: number;
  duration?: number;
}

export interface PollOption {
  post_id: string;
  idx: number;
  label: string;
  votes: number;
}

export interface Post {
  id: string;
  author_id: string;
  kind: PostKind;
  body: string;
  topics: string[];
  link_url: string | null;
  media: PostMedia[];
  repost_of: string | null;
  audience: "public" | "followers";
  comments_policy: "everyone" | "followers" | "off";
  community_id: string | null;
  poll_ends_at: string | null;
  flags: string[];
  hidden: boolean;
  removed_at: string | null;
  like_count: number;
  comment_count: number;
  repost_count: number;
  save_count: number;
  created_at: string;
  edited_at: string | null;
  liked_by_me: boolean;
  saved_by_me: boolean;
  reposted_by_me: boolean;
  my_vote: number | null;
  author: SocialProfile | null;
  poll: PollOption[];
  original_post?: Post | null;
}

const BASE =
  "*, liked_by_me, saved_by_me, reposted_by_me, my_vote, author:social_profiles!social_posts_author_id_fkey(*), poll:social_poll_options(*)";
export const POST_SELECT = `${BASE}, original_post(${BASE})`;

export const PAGE = 15;

/** A plain repost (no text of its own): shown as the original with a "shared by" line. */
export const isPlainRepost = (p: Post) => !!p.repost_of && p.body === "";

export type FeedKind =
  | { type: "following" }
  | { type: "discover" }
  | { type: "author"; id: string }
  | { type: "topic"; slug: string }
  | { type: "search"; q: string }
  | { type: "saved" }
  | { type: "community"; id: string }
  | { type: "collection"; id: string };

export const postKeys = {
  all: ["social", "posts"] as const,
  feed: (f: FeedKind) => ["social", "posts", "feed", f] as const,
  one: (id: string) => ["social", "posts", "one", id] as const,
};

type Page = { posts: Post[]; next: string | number | null };

async function loadPage(
  f: FeedKind,
  cursor: string | number | null,
): Promise<Page> {
  const c = sb();
  const before = typeof cursor === "string" ? cursor : null;
  if (f.type === "following") {
    const { data, error } = await c
      .rpc("social_feed_following", { p_before: before, p_lim: PAGE })
      .select(POST_SELECT);
    if (error) throw error;
    const posts = (data ?? []) as unknown as Post[];
    return {
      posts,
      next: posts.length === PAGE ? posts[posts.length - 1].created_at : null,
    };
  }
  if (f.type === "discover") {
    const offset = typeof cursor === "number" ? cursor : 0;
    const { data, error } = await c
      .rpc("social_feed_discover", { p_offset: offset, p_lim: PAGE })
      .select(POST_SELECT);
    if (error) throw error;
    const posts = (data ?? []) as unknown as Post[];
    return {
      posts,
      next: posts.length === PAGE && offset < 300 ? offset + PAGE : null,
    };
  }
  if (f.type === "search") {
    const { data, error } = await c
      .rpc("social_search_posts", { q: f.q, p_before: before, p_lim: PAGE })
      .select(POST_SELECT);
    if (error) throw error;
    const posts = (data ?? []) as unknown as Post[];
    return {
      posts,
      next: posts.length === PAGE ? posts[posts.length - 1].created_at : null,
    };
  }
  if (f.type === "saved") {
    let q = c
      .from("social_saves")
      .select(`created_at, post:social_posts(${POST_SELECT})`)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    if (before) q = q.lt("created_at", before);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as unknown as {
      created_at: string;
      post: Post | null;
    }[];
    return {
      posts: rows.map((r) => r.post).filter((p): p is Post => !!p),
      next: rows.length === PAGE ? rows[rows.length - 1].created_at : null,
    };
  }
  if (f.type === "collection") {
    // Items carry no foreign key (they can be posts or Knowledge entries), so posts are fetched by id.
    let q = c
      .from("social_collection_items")
      .select("item_id, added_at")
      .eq("collection_id", f.id)
      .eq("item_type", "post")
      .order("added_at", { ascending: false })
      .limit(PAGE);
    if (before) q = q.lt("added_at", before);
    const { data, error } = await q;
    if (error) throw error;
    const rows = (data ?? []) as { item_id: string; added_at: string }[];
    if (!rows.length) return { posts: [], next: null };
    const r = await c
      .from("social_posts")
      .select(POST_SELECT)
      .in(
        "id",
        rows.map((x) => x.item_id),
      );
    if (r.error) throw r.error;
    const byId = new Map(
      ((r.data ?? []) as unknown as Post[]).map((p) => [p.id, p]),
    );
    return {
      posts: rows.map((x) => byId.get(x.item_id)).filter((p): p is Post => !!p),
      next: rows.length === PAGE ? rows[rows.length - 1].added_at : null,
    };
  }
  let q = c
    .from("social_posts")
    .select(POST_SELECT)
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (f.type === "author") q = q.eq("author_id", f.id).is("community_id", null);
  if (f.type === "topic")
    q = q.contains("topics", [f.slug]).is("community_id", null);
  if (f.type === "community") q = q.eq("community_id", f.id);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q;
  if (error) throw error;
  const posts = (data ?? []) as unknown as Post[];
  return {
    posts,
    next: posts.length === PAGE ? posts[posts.length - 1].created_at : null,
  };
}

export function useFeed(f: FeedKind, enabled = true) {
  return useInfiniteQuery({
    queryKey: postKeys.feed(f),
    enabled,
    initialPageParam: null as string | number | null,
    queryFn: ({ pageParam }) => loadPage(f, pageParam),
    getNextPageParam: (last) => last.next,
  });
}

export function usePost(id: string) {
  return useQuery({
    queryKey: postKeys.one(id),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_posts")
        .select(POST_SELECT)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as Post | null) ?? null;
    },
  });
}

/* --------------------------- cache patching ---------------------------- */

function patchOne(p: Post, id: string, fn: (p: Post) => Post): Post {
  let out = p.id === id ? fn(p) : p;
  if (out.original_post && out.original_post.id === id)
    out = { ...out, original_post: fn(out.original_post) };
  return out;
}

/** Applies a change to a post everywhere it is cached (feeds, profile, detail). */
export function patchPost(qc: QueryClient, id: string, fn: (p: Post) => Post) {
  qc.setQueriesData<InfiniteData<Page> | Post | null>(
    { queryKey: postKeys.all },
    (old) => {
      if (!old) return old;
      if ("pages" in old)
        return {
          ...old,
          pages: old.pages.map((pg) => ({
            ...pg,
            posts: pg.posts.map((p) => patchOne(p, id, fn)),
          })),
        };
      if ("id" in old) return patchOne(old, id, fn);
      return old;
    },
  );
}

export function dropPost(qc: QueryClient, id: string) {
  qc.setQueriesData<InfiniteData<Page> | Post | null>(
    { queryKey: postKeys.all },
    (old) => {
      if (!old || !("pages" in old)) return old;
      return {
        ...old,
        pages: old.pages.map((pg) => ({
          ...pg,
          posts: pg.posts.filter((p) => p.id !== id && p.repost_of !== id),
        })),
      };
    },
  );
}

/* ------------------------------ mutations ------------------------------ */

export function useLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, like }: { id: string; like: boolean }) => {
      const q = sb().from("social_post_likes");
      const { error } = like
        ? await q.insert({ post_id: id })
        : await q.delete().eq("post_id", id);
      if (error) throw error;
    },
    onMutate: ({ id, like }) =>
      patchPost(qc, id, (p) => ({
        ...p,
        liked_by_me: like,
        like_count: Math.max(0, p.like_count + (like ? 1 : -1)),
      })),
    onError: (_e, { id, like }) =>
      patchPost(qc, id, (p) => ({
        ...p,
        liked_by_me: !like,
        like_count: Math.max(0, p.like_count + (like ? -1 : 1)),
      })),
  });
}

export function useSave() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, save }: { id: string; save: boolean }) => {
      const q = sb().from("social_saves");
      const { error } = save
        ? await q.insert({ post_id: id })
        : await q.delete().eq("post_id", id);
      if (error) throw error;
    },
    onMutate: ({ id, save }) =>
      patchPost(qc, id, (p) => ({ ...p, saved_by_me: save })),
    onError: (_e, { id, save }) =>
      patchPost(qc, id, (p) => ({ ...p, saved_by_me: !save })),
    onSettled: () =>
      qc.invalidateQueries({ queryKey: postKeys.feed({ type: "saved" }) }),
  });
}

export function useRepost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      repost,
      me,
    }: {
      id: string;
      repost: boolean;
      me: string;
    }) => {
      const q = sb().from("social_posts");
      const { error } = repost
        ? await q.insert({ repost_of: id })
        : await q
            .delete()
            .eq("repost_of", id)
            .eq("author_id", me)
            .eq("body", "");
      if (error) throw error;
    },
    onMutate: ({ id, repost }) =>
      patchPost(qc, id, (p) => ({
        ...p,
        reposted_by_me: repost,
        repost_count: Math.max(0, p.repost_count + (repost ? 1 : -1)),
      })),
    onError: (_e, { id, repost }) =>
      patchPost(qc, id, (p) => ({
        ...p,
        reposted_by_me: !repost,
        repost_count: Math.max(0, p.repost_count + (repost ? -1 : 1)),
      })),
    onSettled: () =>
      qc.invalidateQueries({ queryKey: postKeys.feed({ type: "following" }) }),
  });
}

export function useVote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, idx }: { id: string; idx: number }) => {
      const { error } = await sb()
        .from("social_poll_votes")
        .insert({ post_id: id, idx });
      if (error) throw error;
    },
    onMutate: ({ id, idx }) =>
      patchPost(qc, id, (p) => ({
        ...p,
        my_vote: idx,
        poll: p.poll.map((o) =>
          o.idx === idx ? { ...o, votes: o.votes + 1 } : o,
        ),
      })),
    onError: (_e, { id, idx }) =>
      patchPost(qc, id, (p) => ({
        ...p,
        my_vote: null,
        poll: p.poll.map((o) =>
          o.idx === idx ? { ...o, votes: Math.max(0, o.votes - 1) } : o,
        ),
      })),
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (post: Post) => {
      const { error } = await sb()
        .from("social_posts")
        .delete()
        .eq("id", post.id);
      if (error) throw error;
      const paths = post.media.map((m) => m.path);
      if (paths.length) await sb().storage.from("social").remove(paths);
    },
    onSuccess: (_d, post) => {
      dropPost(qc, post.id);
      void qc.invalidateQueries({ queryKey: ["social", "account"] });
    },
  });
}

export function useEditPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      id: string;
      body: string;
      topics: string[];
      audience: Post["audience"];
      comments_policy: Post["comments_policy"];
    }) => {
      const { id, ...patch } = input;
      const { data, error } = await sb()
        .from("social_posts")
        .update(patch)
        .eq("id", id)
        .select("body, topics, audience, comments_policy, edited_at, flags")
        .single();
      if (error) throw error;
      return data as Pick<
        Post,
        | "body"
        | "topics"
        | "audience"
        | "comments_policy"
        | "edited_at"
        | "flags"
      >;
    },
    onSuccess: (data, { id }) => patchPost(qc, id, (p) => ({ ...p, ...data })),
  });
}

export interface NewPost {
  kind: Exclude<PostKind, "poll">;
  body: string;
  topics: string[];
  link_url: string | null;
  media: UploadedMedia[];
  audience: Post["audience"];
  comments_policy: Post["comments_policy"];
  repost_of?: string | null;
  community_id?: string | null;
}

export async function createPost(input: NewPost) {
  const media: PostMedia[] = input.media.map((m) => ({
    path: m.path,
    kind: m.kind === "video" ? "video" : "image",
    mime: m.mime,
    w: m.width,
    h: m.height,
    duration: m.duration,
  }));
  const { data, error } = await sb()
    .from("social_posts")
    .insert({
      kind: input.kind,
      body: input.body,
      topics: input.topics,
      link_url: input.link_url,
      media,
      audience: input.audience,
      comments_policy: input.comments_policy,
      repost_of: input.repost_of ?? null,
      community_id: input.community_id ?? null,
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

export async function createPoll(input: {
  body: string;
  options: string[];
  hours: number;
  topics: string[];
  audience: Post["audience"];
}) {
  const { data, error } = await sb().rpc("social_create_poll", {
    p_body: input.body,
    p_options: input.options,
    p_hours: input.hours,
    p_topics: input.topics,
    p_audience: input.audience,
  });
  if (error) throw error;
  return (data as { id: string }).id;
}

/* ------------------------------- comments ------------------------------ */

export interface Comment {
  id: string;
  post_id: string;
  author_id: string;
  parent_id: string | null;
  body: string;
  flags: string[];
  like_count: number;
  reply_count: number;
  hidden: boolean;
  removed_at: string | null;
  created_at: string;
  edited_at: string | null;
  author: SocialProfile | null;
}

const COMMENT_SELECT =
  "*, author:social_profiles!social_comments_author_id_fkey(*)";
const CPAGE = 20;

export function useComments(
  postId: string,
  parentId: string | null,
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: ["social", "comments", postId, parentId ?? "root"],
    enabled,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let q = sb()
        .from("social_comments")
        .select(COMMENT_SELECT)
        .eq("post_id", postId)
        .order("created_at", { ascending: true })
        .limit(CPAGE);
      q = parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null);
      if (pageParam) q = q.gt("created_at", pageParam);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Comment[];
    },
    getNextPageParam: (last) =>
      last.length === CPAGE ? last[last.length - 1].created_at : null,
  });
}

export function useMyCommentLikes(ids: string[]) {
  return useQuery({
    queryKey: ["social", "comment-likes", ids.join(",")],
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_comment_likes")
        .select("comment_id")
        .in("comment_id", ids);
      if (error) throw error;
      return new Set((data ?? []).map((r) => r.comment_id as string));
    },
  });
}

export function useCommentActions(postId: string) {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["social", "comments", postId] });
    void qc.invalidateQueries({ queryKey: ["social", "comment-likes"] });
  };
  const add = useMutation({
    mutationFn: async ({
      body,
      parentId,
    }: {
      body: string;
      parentId: string | null;
    }) => {
      const { error } = await sb()
        .from("social_comments")
        .insert({ post_id: postId, parent_id: parentId, body });
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      patchPost(qc, postId, (p) => ({
        ...p,
        comment_count: p.comment_count + 1,
      }));
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_comments")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      refresh();
      void qc.invalidateQueries({ queryKey: postKeys.one(postId) });
    },
  });
  const like = useMutation({
    mutationFn: async ({ id, like }: { id: string; like: boolean }) => {
      const q = sb().from("social_comment_likes");
      const { error } = like
        ? await q.insert({ comment_id: id })
        : await q.delete().eq("comment_id", id);
      if (error) throw error;
    },
    onSettled: refresh,
  });
  return { add, remove, like };
}

/* ------------------------------- trends -------------------------------- */

export function useTrendingTopics(hours = 72, lim = 8) {
  return useQuery({
    queryKey: ["social", "trending", hours, lim],
    queryFn: async () => {
      const { data, error } = await sb().rpc("social_trending_topics", {
        p_hours: hours,
        p_lim: lim,
      });
      if (error) throw error;
      return (data ?? []) as { topic: string; posts: number }[];
    },
    staleTime: 5 * 60_000,
  });
}

/** Absolute link to a post, for sharing. */
export const postUrl = (id: string) =>
  typeof window === "undefined"
    ? `/app/social/post/${id}`
    : `${window.location.origin}/app/social/post/${id}`;
