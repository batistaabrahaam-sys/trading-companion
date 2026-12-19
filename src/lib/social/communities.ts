"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type QueryClient,
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { sb } from "./account";
import {
  MediaError,
  type UploadedMedia,
  kindOf,
  removeSocialMedia,
  uploadSocialMedia,
} from "./media";
import {
  type LinkState,
  type Message,
  type MessagePage,
  type Outgoing,
  dropIn,
  upsertIn,
} from "./messages";
import type { SocialProfile } from "./types";

/* --------------------------------- types -------------------------------- */

export type CommunityRole = "owner" | "admin" | "moderator" | "member";
export type Perm =
  | "post_announcements"
  | "manage_channels"
  | "manage_events"
  | "pin_messages"
  | "moderate";

export interface Community {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  visibility: "public" | "private";
  rules: string[];
  cover_path: string | null;
  owner_id: string | null;
  member_count: number;
  created_at: string;
  updated_at: string;
}

export interface CustomRole {
  id: string;
  community_id: string;
  name: string;
  color: string;
  permissions: Perm[];
}

export interface CommunityMember {
  community_id: string;
  user_id: string;
  role: CommunityRole;
  status: "active" | "pending" | "banned";
  custom_role_id: string | null;
  muted_until: string | null;
  notify: boolean;
  joined_at: string;
  profile?: SocialProfile | null;
}

export interface Channel {
  id: string;
  community_id: string;
  name: string;
  kind: "announcements" | "chat" | "education";
  topic: string;
  position: number;
  last_message_at: string | null;
}

export interface ChannelMessage extends Message {
  channel_id: string;
  community_id: string;
  pinned: boolean;
}

export interface CommunityEvent {
  id: string;
  community_id: string;
  created_by: string | null;
  title: string;
  description: string;
  location: string;
  starts_at: string;
  ends_at: string | null;
  going_count: number;
  created_at: string;
}

export interface MyCommunity {
  id: string;
  slug: string;
  name: string;
  category: string;
  visibility: "public" | "private";
  cover_path: string | null;
  member_count: number;
  my_role: CommunityRole;
  unread: boolean;
  last_activity: string;
}

export const ROLE_LABEL: Record<CommunityRole, string> = {
  owner: "Propietario",
  admin: "Admin",
  moderator: "Moderador",
  member: "Miembro",
};

export const PERMS: { key: Perm; label: string }[] = [
  { key: "post_announcements", label: "Publicar en anuncios" },
  { key: "manage_channels", label: "Gestionar canales" },
  { key: "manage_events", label: "Gestionar eventos" },
  { key: "pin_messages", label: "Fijar mensajes" },
  { key: "moderate", label: "Moderar (silenciar, expulsar, borrar)" },
];

export const CHANNEL_KINDS: {
  value: Channel["kind"];
  label: string;
  hint: string;
}[] = [
  { value: "chat", label: "Conversación", hint: "Todos los miembros escriben" },
  {
    value: "announcements",
    label: "Anuncios",
    hint: "Solo quien tenga permiso publica",
  },
  { value: "education", label: "Educativo", hint: "Guías, recursos y dudas" },
];

export const rank = (r: CommunityRole) =>
  ({ owner: 3, admin: 2, moderator: 1, member: 0 })[r];

/** Client copy of social_int.community_can, only to show the right buttons. */
export function can(
  me: CommunityMember | null | undefined,
  role: CustomRole | null | undefined,
  perm: Perm,
) {
  if (!me || me.status !== "active") return false;
  if (me.role === "owner" || me.role === "admin") return true;
  if (
    me.role === "moderator" &&
    [
      "moderate",
      "pin_messages",
      "post_announcements",
      "manage_events",
    ].includes(perm)
  )
    return true;
  return !!role?.permissions.includes(perm);
}

export const comKeys = {
  all: ["social", "communities"] as const,
  discover: (q: string, category: string | null) =>
    ["social", "communities", "discover", q, category] as const,
  mine: ["social", "communities", "mine"] as const,
  bySlug: (slug: string) => ["social", "communities", "slug", slug] as const,
  channels: (id: string) => ["social", "communities", id, "channels"] as const,
  unread: (id: string) => ["social", "communities", id, "unread"] as const,
  members: (id: string, status: string) =>
    ["social", "communities", id, "members", status] as const,
  roles: (id: string) => ["social", "communities", id, "roles"] as const,
  events: (id: string) => ["social", "communities", id, "events"] as const,
  messages: (ch: string) => ["social", "channel", ch, "messages"] as const,
  pinned: (ch: string) => ["social", "channel", ch, "pinned"] as const,
};

/* ------------------------------ communities ------------------------------ */

const PAGE = 24;

export function useDiscoverCommunities(q: string, category: string | null) {
  const term = q.trim();
  return useInfiniteQuery({
    queryKey: comKeys.discover(term, category),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let req = sb()
        .from("social_communities")
        .select("*")
        .order("member_count", { ascending: false })
        .order("created_at", { ascending: false })
        .range(pageParam, pageParam + PAGE - 1);
      if (term)
        req = req.ilike(
          "name",
          `%${term.replace(/[%_\\]/g, (c) => "\\" + c)}%`,
        );
      if (category) req = req.eq("category", category);
      const { data, error } = await req;
      if (error) throw error;
      return (data ?? []) as Community[];
    },
    getNextPageParam: (last, all) =>
      last.length === PAGE ? all.length * PAGE : null,
  });
}

/** My memberships of any status, to show Join / Requested / Joined. */
export function useMyMemberships(userId: string) {
  return useQuery({
    queryKey: [...comKeys.all, "memberships", userId],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_community_members")
        .select("community_id, status")
        .eq("user_id", userId);
      if (error) throw error;
      return new Map(
        (data ?? []).map((r) => [
          r.community_id as string,
          r.status as CommunityMember["status"],
        ]),
      );
    },
  });
}

export function useMyCommunities() {
  return useQuery({
    queryKey: comKeys.mine,
    queryFn: async () => {
      const { data, error } = await sb().rpc("social_my_communities");
      if (error) throw error;
      return (data ?? []) as MyCommunity[];
    },
  });
}

export interface CommunityState {
  community: Community;
  me: CommunityMember | null;
  myRole: CustomRole | null;
}

export function useCommunity(slug: string, userId: string) {
  return useQuery({
    queryKey: comKeys.bySlug(slug),
    queryFn: async (): Promise<CommunityState | null> => {
      const c = sb();
      const { data, error } = await c
        .from("social_communities")
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const community = data as Community;
      const m = await c
        .from("social_community_members")
        .select("*")
        .eq("community_id", community.id)
        .eq("user_id", userId)
        .maybeSingle();
      if (m.error) throw m.error;
      const me = (m.data as CommunityMember | null) ?? null;
      let myRole: CustomRole | null = null;
      if (me?.custom_role_id) {
        const r = await c
          .from("social_community_roles")
          .select("*")
          .eq("id", me.custom_role_id)
          .maybeSingle();
        myRole = (r.data as CustomRole | null) ?? null;
      }
      return { community, me, myRole };
    },
  });
}

export function useSuggestedCommunities(userId: string, limit = 3) {
  const mine = useMyMemberships(userId);
  const q = useQuery({
    queryKey: [...comKeys.all, "suggested"],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_communities")
        .select("*")
        .order("member_count", { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data ?? []) as Community[];
    },
  });
  const list = (q.data ?? [])
    .filter((c) => !mine.data?.has(c.id))
    .slice(0, limit);
  return { ...q, isPending: q.isPending || mine.isPending, data: list };
}

function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}
export { slugify as communitySlug };

export async function uploadCover(
  communityId: string,
  userId: string,
  file: File,
) {
  if (kindOf(file) !== "image")
    throw new MediaError("Elige una imagen JPG, PNG, WebP o GIF.");
  const up = await uploadSocialMedia(
    `communities/${communityId}/${userId}`,
    file,
    ["image"],
  );
  return up.path;
}

export interface CommunityInput {
  name: string;
  slug: string;
  description: string;
  category: string;
  visibility: "public" | "private";
  rules: string[];
}

/**
 * Creates the community and then uploads its cover. The community exists once the first step
 * succeeds, so a failed cover is returned as `coverError` instead of thrown.
 */
export async function createCommunity(
  input: CommunityInput,
  userId: string,
  cover?: File | null,
): Promise<{ slug: string; coverError: unknown }> {
  const { data, error } = await sb().rpc("social_create_community", {
    p_name: input.name,
    p_slug: input.slug,
    p_description: input.description,
    p_category: input.category,
    p_visibility: input.visibility,
    p_rules: input.rules,
  });
  if (error) throw error;
  const slug = data as string;
  if (!cover) return { slug, coverError: null };
  let path: string | null = null;
  try {
    const { data: c, error: e1 } = await sb()
      .from("social_communities")
      .select("id")
      .eq("slug", slug)
      .single();
    if (e1) throw e1;
    path = await uploadCover(c.id as string, userId, cover);
    const { error: e2 } = await sb()
      .from("social_communities")
      .update({ cover_path: path })
      .eq("id", c.id);
    if (e2) throw e2;
    return { slug, coverError: null };
  } catch (e) {
    if (path) await removeSocialMedia([path]);
    return { slug, coverError: e };
  }
}

export function useCommunityActions(c: Pick<Community, "id" | "slug">) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: comKeys.all });
  const rpc = (fn: string) => async (args: Record<string, unknown>) => {
    const { data, error } = await sb().rpc(fn, { p_community: c.id, ...args });
    if (error) throw error;
    return data;
  };
  const opts = { onSettled: refresh };
  return {
    join: useMutation({
      mutationFn: () => rpc("social_join_community")({}) as Promise<string>,
      ...opts,
    }),
    leave: useMutation({
      mutationFn: async (userId: string) => {
        const { error } = await sb()
          .from("social_community_members")
          .delete()
          .eq("community_id", c.id)
          .eq("user_id", userId);
        if (error) throw error;
      },
      ...opts,
    }),
    answer: useMutation({
      mutationFn: ({ user, accept }: { user: string; accept: boolean }) =>
        rpc("social_community_answer")({ p_user: user, p_accept: accept }),
      ...opts,
    }),
    kick: useMutation({
      mutationFn: (user: string) =>
        rpc("social_community_kick")({ p_user: user }),
      ...opts,
    }),
    ban: useMutation({
      mutationFn: ({ user, ban }: { user: string; ban: boolean }) =>
        rpc("social_community_ban")({ p_user: user, p_ban: ban }),
      ...opts,
    }),
    timeout: useMutation({
      mutationFn: ({ user, minutes }: { user: string; minutes: number }) =>
        rpc("social_community_timeout")({ p_user: user, p_minutes: minutes }),
      ...opts,
    }),
    setRole: useMutation({
      mutationFn: ({
        user,
        role,
      }: {
        user: string;
        role: Exclude<CommunityRole, "owner">;
      }) => rpc("social_community_set_role")({ p_user: user, p_role: role }),
      ...opts,
    }),
    setCustomRole: useMutation({
      mutationFn: ({ user, role }: { user: string; role: string | null }) =>
        rpc("social_community_set_custom_role")({ p_user: user, p_role: role }),
      ...opts,
    }),
    transfer: useMutation({
      mutationFn: (user: string) =>
        rpc("social_community_transfer")({ p_user: user }),
      ...opts,
    }),
    setNotify: useMutation({
      mutationFn: async ({
        userId,
        notify,
      }: {
        userId: string;
        notify: boolean;
      }) => {
        const { error } = await sb()
          .from("social_community_members")
          .update({ notify })
          .eq("community_id", c.id)
          .eq("user_id", userId);
        if (error) throw error;
      },
      ...opts,
    }),
    update: useMutation({
      mutationFn: async ({
        patch,
        cover,
        current,
        userId,
      }: {
        patch: Partial<Omit<CommunityInput, "slug">>;
        cover?: File | null;
        current: Community;
        userId: string;
      }) => {
        let cover_path = current.cover_path;
        if (cover) cover_path = await uploadCover(c.id, userId, cover);
        else if (cover === null) cover_path = null;
        const { error } = await sb()
          .from("social_communities")
          .update({ ...patch, cover_path })
          .eq("id", c.id);
        if (error) {
          if (cover && cover_path) await removeSocialMedia([cover_path]);
          throw error;
        }
        // the old cover goes once nothing points to it (only its uploader can delete it)
        if (current.cover_path && current.cover_path !== cover_path)
          void removeSocialMedia([current.cover_path]);
      },
      ...opts,
    }),
    remove: useMutation({
      mutationFn: async (coverPath: string | null) => {
        const { error } = await sb()
          .from("social_communities")
          .delete()
          .eq("id", c.id);
        if (error) throw error;
        // storage lets each member delete only their own uploads; the rest stays private
        if (coverPath)
          void removeSocialMedia([coverPath]).catch(() => undefined);
      },
      onSettled: () => qc.removeQueries({ queryKey: comKeys.all }),
    }),
  };
}

/* -------------------------------- members -------------------------------- */

const MEMBERS_PAGE = 50;

export function useCommunityMembers(
  communityId: string,
  status: CommunityMember["status"],
  enabled = true,
) {
  return useInfiniteQuery({
    queryKey: comKeys.members(communityId, status),
    enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await sb()
        .from("social_community_members")
        .select(
          "*, profile:social_profiles!social_community_members_user_id_fkey(*)",
        )
        .eq("community_id", communityId)
        .eq("status", status)
        .order("joined_at", { ascending: true })
        .range(pageParam, pageParam + MEMBERS_PAGE - 1);
      if (error) throw error;
      return (data ?? []) as CommunityMember[];
    },
    getNextPageParam: (last, all) =>
      last.length === MEMBERS_PAGE ? all.length * MEMBERS_PAGE : null,
  });
}

/** Owner, admins and moderators, highest role first. */
export function useCommunityStaff(communityId: string) {
  return useQuery({
    queryKey: [...comKeys.members(communityId, "staff")],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_community_members")
        .select(
          "*, profile:social_profiles!social_community_members_user_id_fkey(*)",
        )
        .eq("community_id", communityId)
        .eq("status", "active")
        .in("role", ["owner", "admin", "moderator"])
        .order("joined_at")
        .limit(60);
      if (error) throw error;
      return ((data ?? []) as CommunityMember[]).sort(
        (a, b) => rank(b.role) - rank(a.role),
      );
    },
  });
}

export function useCommunityRoles(communityId: string, enabled = true) {
  return useQuery({
    queryKey: comKeys.roles(communityId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_community_roles")
        .select("*")
        .eq("community_id", communityId)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as CustomRole[];
    },
  });
}

export function useRoleActions(communityId: string) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: comKeys.all });
  return {
    save: useMutation({
      mutationFn: async (r: {
        id?: string;
        name: string;
        color: string;
        permissions: Perm[];
      }) => {
        const t = sb().from("social_community_roles");
        const { error } = r.id
          ? await t
              .update({
                name: r.name,
                color: r.color,
                permissions: r.permissions,
              })
              .eq("id", r.id)
          : await t.insert({
              community_id: communityId,
              name: r.name,
              color: r.color,
              permissions: r.permissions,
            });
        if (error) throw error;
      },
      onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await sb()
          .from("social_community_roles")
          .delete()
          .eq("id", id);
        if (error) throw error;
      },
      onSettled: refresh,
    }),
  };
}

/* -------------------------------- channels ------------------------------- */

export function useChannels(communityId: string, enabled = true) {
  return useQuery({
    queryKey: comKeys.channels(communityId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_channels")
        .select("*")
        .eq("community_id", communityId)
        .order("position")
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as Channel[];
    },
  });
}

export function useChannelUnread(communityId: string, enabled = true) {
  return useQuery({
    queryKey: comKeys.unread(communityId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb().rpc("social_channel_unread", {
        p_community: communityId,
      });
      if (error) throw error;
      return new Set(
        ((data ?? []) as { channel_id: string; unread: boolean }[])
          .filter((r) => r.unread)
          .map((r) => r.channel_id),
      );
    },
  });
}

export function useChannelActions(communityId: string) {
  const qc = useQueryClient();
  const refresh = () =>
    qc.invalidateQueries({ queryKey: comKeys.channels(communityId) });
  return {
    save: useMutation({
      mutationFn: async (ch: {
        id?: string;
        name: string;
        kind: Channel["kind"];
        topic: string;
        position?: number;
      }) => {
        const t = sb().from("social_channels");
        const { error } = ch.id
          ? await t
              .update({ name: ch.name, kind: ch.kind, topic: ch.topic })
              .eq("id", ch.id)
          : await t.insert({
              community_id: communityId,
              name: ch.name,
              kind: ch.kind,
              topic: ch.topic,
              position: ch.position ?? 99,
            });
        if (error) throw error;
      },
      onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await sb()
          .from("social_channels")
          .delete()
          .eq("id", id);
        if (error) throw error;
      },
      onSettled: refresh,
    }),
  };
}

/* ---------------------------- channel messages --------------------------- */

const MSG_PAGE = 40;

type ChannelRow = Omit<ChannelMessage, "kind" | "conversation_id" | "story_id">;

/** Channel rows in the shape the chat bubbles use. */
function toMessage(r: ChannelRow): ChannelMessage {
  const kind: Message["kind"] = !r.attachment
    ? "text"
    : r.attachment.mime === "application/pdf"
      ? "file"
      : "image";
  return { ...r, kind, conversation_id: r.channel_id, story_id: null };
}

async function channelExtras(messages: ChannelMessage[]) {
  const c = sb();
  const ids = messages.map((m) => m.id);
  const replyIds = [
    ...new Set(messages.map((m) => m.reply_to).filter((x): x is string => !!x)),
  ];
  const [rx, rp] = await Promise.all([
    ids.length
      ? c
          .from("social_channel_reactions")
          .select("message_id, user_id, emoji")
          .in("message_id", ids)
      : Promise.resolve({ data: [], error: null }),
    replyIds.length
      ? c.from("social_channel_messages").select("*").in("id", replyIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const reactions: MessagePage["reactions"] = {};
  for (const r of (rx.data ?? []) as {
    message_id: string;
    user_id: string;
    emoji: string;
  }[])
    (reactions[r.message_id] ??= []).push({
      user_id: r.user_id,
      emoji: r.emoji,
    });
  const replies: MessagePage["replies"] = {};
  for (const m of (rp.data ?? []) as ChannelRow[]) replies[m.id] = toMessage(m);
  return { reactions, replies };
}

export interface ChannelPage {
  messages: ChannelMessage[];
  reactions: MessagePage["reactions"];
  replies: MessagePage["replies"];
  next: string | null;
}

export function useChannelMessages(channelId: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: comKeys.messages(channelId),
    enabled,
    initialPageParam: null as string | null,
    staleTime: Infinity,
    queryFn: async ({ pageParam }): Promise<ChannelPage> => {
      let q = sb()
        .from("social_channel_messages")
        .select("*")
        .eq("channel_id", channelId)
        .order("created_at", { ascending: false })
        .limit(MSG_PAGE);
      if (pageParam) q = q.lt("created_at", pageParam);
      const { data, error } = await q;
      if (error) throw error;
      const messages = ((data ?? []) as ChannelRow[]).map(toMessage);
      const extra = await channelExtras(messages);
      return {
        messages,
        ...extra,
        next:
          messages.length === MSG_PAGE
            ? messages[messages.length - 1].created_at
            : null,
      };
    },
    getNextPageParam: (last) => last.next,
  });
}

export function usePinnedMessages(channelId: string, enabled: boolean) {
  return useQuery({
    queryKey: comKeys.pinned(channelId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_channel_messages")
        .select("*")
        .eq("channel_id", channelId)
        .eq("pinned", true)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data ?? []) as ChannelRow[]).map(toMessage);
    },
  });
}

async function refreshChannelMessage(
  qc: QueryClient,
  channelId: string,
  id: string,
) {
  const { data } = await sb()
    .from("social_channel_messages")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!data) {
    dropIn(qc, comKeys.messages(channelId), id);
    return null;
  }
  const m = toMessage(data as ChannelRow);
  upsertIn(qc, comKeys.messages(channelId), m, await channelExtras([m]));
  return m;
}

export async function sendChannelMessage(
  qc: QueryClient,
  userId: string,
  ch: Pick<Channel, "id" | "community_id">,
  out: Outgoing,
) {
  const kind =
    out.kind === "file" ? "file" : out.kind === "image" ? "image" : "text";
  const temp: ChannelMessage = {
    id: `tmp-${crypto.randomUUID()}`,
    conversation_id: ch.id,
    channel_id: ch.id,
    community_id: ch.community_id,
    sender_id: userId,
    kind,
    body: out.body?.trim() ?? "",
    attachment: null,
    reply_to: out.replyTo ?? null,
    story_id: null,
    flags: [],
    hidden: false,
    pinned: false,
    deleted_at: null,
    created_at: new Date().toISOString(),
    pending: true,
  };
  const key = comKeys.messages(ch.id);
  upsertIn(qc, key, temp);
  let up: UploadedMedia | null = null;
  try {
    let attachment = null;
    if (out.file) {
      up = await uploadSocialMedia(
        `communities/${ch.community_id}/${userId}`,
        out.file,
        kind === "file" ? ["file"] : ["image"],
      );
      attachment = {
        path: up.path,
        mime: up.mime,
        size: up.size,
        name: out.file.name?.slice(0, 120),
        width: up.width,
        height: up.height,
      };
    }
    const { data, error } = await sb()
      .from("social_channel_messages")
      .insert({
        channel_id: ch.id,
        body: temp.body,
        attachment,
        reply_to: temp.reply_to,
      })
      .select("*")
      .single();
    if (error) throw error;
    dropIn(qc, key, temp.id);
    upsertIn(qc, key, toMessage(data as ChannelRow));
    void qc.invalidateQueries({ queryKey: comKeys.mine });
  } catch (e) {
    dropIn(qc, key, temp.id);
    if (up) await removeSocialMedia([up.path]);
    throw e;
  }
}

export function useChannelMessageActions(channelId: string, userId: string) {
  const qc = useQueryClient();
  const refresh = (id: string) => {
    void refreshChannelMessage(qc, channelId, id);
    void qc.invalidateQueries({ queryKey: comKeys.pinned(channelId) });
  };
  return {
    remove: useMutation({
      mutationFn: async (m: ChannelMessage) => {
        const { error } = await sb().rpc("social_delete_channel_message", {
          p_id: m.id,
        });
        if (error) throw error;
        // storage lets each member delete only their own uploads; the rest stays private
        if (m.attachment?.path && m.sender_id === userId)
          void removeSocialMedia([m.attachment.path]).catch(() => undefined);
      },
      onSuccess: (_d, m) => refresh(m.id),
    }),
    pin: useMutation({
      mutationFn: async ({ m, pin }: { m: ChannelMessage; pin: boolean }) => {
        const { error } = await sb().rpc("social_pin_channel_message", {
          p_id: m.id,
          p_pin: pin,
        });
        if (error) throw error;
      },
      onSuccess: (_d, v) => refresh(v.m.id),
    }),
    react: useMutation({
      mutationFn: async ({
        m,
        emoji,
        mine,
      }: {
        m: ChannelMessage;
        emoji: string | null;
        mine: string | null;
      }) => {
        const t = () => sb().from("social_channel_reactions");
        const { error } = !emoji
          ? await t().delete().eq("message_id", m.id).eq("user_id", userId)
          : mine
            ? await t()
                .update({ emoji })
                .eq("message_id", m.id)
                .eq("user_id", userId)
            : await t().insert({ message_id: m.id, emoji });
        if (error) throw error;
      },
      onSettled: (_d, _e, v) =>
        void refreshChannelMessage(qc, channelId, v.m.id),
    }),
  };
}

export async function markChannelRead(channelId: string) {
  await sb().rpc("social_channel_mark_read", { p_channel: channelId });
}

/**
 * Live updates of an open channel over the private "channel:<id>" topic: new, deleted and
 * pinned messages, reactions and typing. After a reconnection the channel is refreshed.
 */
export function useChannelLive(
  channelId: string,
  userId: string,
  enabled = true,
) {
  const qc = useQueryClient();
  const [state, setState] = useState<LinkState>("connecting");
  const [typing, setTyping] = useState<Record<string, number>>({});
  const channel = useRef<ReturnType<ReturnType<typeof sb>["channel"]> | null>(
    null,
  );
  const lastTyping = useRef(0);
  const wasLive = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    const c = sb();
    let cancelled = false;
    const byId = (p: Record<string, unknown>, key: "id" | "message_id") =>
      (p.payload as Record<string, string>)?.[key];
    void (async () => {
      await c.realtime.setAuth();
      if (cancelled) return;
      const ch = c
        .channel(`channel:${channelId}`, { config: { private: true } })
        .on("broadcast", { event: "message" }, (p) => {
          const id = byId(p, "id");
          if (id) void refreshChannelMessage(qc, channelId, id);
        })
        .on("broadcast", { event: "message_update" }, (p) => {
          const id = byId(p, "id");
          if (id) void refreshChannelMessage(qc, channelId, id);
          void qc.invalidateQueries({ queryKey: comKeys.pinned(channelId) });
        })
        .on("broadcast", { event: "reaction" }, (p) => {
          const id = byId(p, "message_id");
          if (id) void refreshChannelMessage(qc, channelId, id);
        })
        .on("broadcast", { event: "typing" }, (p) => {
          const who = (p.payload as { user_id?: string })?.user_id;
          if (who && who !== userId)
            setTyping((t) => ({ ...t, [who]: Date.now() }));
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setState("live");
            if (wasLive.current)
              void qc.invalidateQueries({
                queryKey: comKeys.messages(channelId),
              });
            wasLive.current = true;
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            setState("offline");
          }
        });
      channel.current = ch;
    })();
    return () => {
      cancelled = true;
      if (channel.current) void c.removeChannel(channel.current);
      channel.current = null;
    };
  }, [channelId, userId, qc, enabled]);

  useEffect(() => {
    if (!Object.keys(typing).length) return;
    const t = setInterval(() => {
      const now = Date.now();
      setTyping((cur) => {
        const next = Object.fromEntries(
          Object.entries(cur).filter(([, at]) => now - at < 4000),
        );
        return Object.keys(next).length === Object.keys(cur).length
          ? cur
          : next;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [typing]);

  const sendTyping = useCallback(() => {
    const now = Date.now();
    if (now - lastTyping.current < 2500 || !channel.current) return;
    lastTyping.current = now;
    void channel.current.send({
      type: "broadcast",
      event: "typing",
      payload: { user_id: userId },
    });
  }, [userId]);

  return { state, typingIds: Object.keys(typing), sendTyping };
}

/** Public profiles of the given people (message senders), fetched as a batch. */
export function useProfiles(ids: string[]) {
  const key = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["social", "profiles", key],
    enabled: key.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_profiles")
        .select("*")
        .in("id", key);
      if (error) throw error;
      return new Map(((data ?? []) as SocialProfile[]).map((p) => [p.id, p]));
    },
  });
}

/* --------------------------------- events -------------------------------- */

export function useCommunityEvents(
  communityId: string,
  userId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: comKeys.events(communityId),
    enabled,
    queryFn: async () => {
      const c = sb();
      const since = new Date(Date.now() - 3 * 3600e3).toISOString();
      const [up, past] = await Promise.all([
        c
          .from("social_community_events")
          .select("*")
          .eq("community_id", communityId)
          .gte("starts_at", since)
          .order("starts_at")
          .limit(50),
        c
          .from("social_community_events")
          .select("*")
          .eq("community_id", communityId)
          .lt("starts_at", since)
          .order("starts_at", { ascending: false })
          .limit(20),
      ]);
      if (up.error) throw up.error;
      if (past.error) throw past.error;
      const events = [
        ...(up.data ?? []),
        ...(past.data ?? []),
      ] as CommunityEvent[];
      const mine = events.length
        ? await c
            .from("social_event_rsvps")
            .select("event_id")
            .eq("user_id", userId)
            .in(
              "event_id",
              events.map((e) => e.id),
            )
        : { data: [] as { event_id: string }[] };
      return {
        upcoming: (up.data ?? []) as CommunityEvent[],
        past: (past.data ?? []) as CommunityEvent[],
        going: new Set((mine.data ?? []).map((r) => r.event_id as string)),
      };
    },
  });
}

export interface EventInput {
  title: string;
  description: string;
  location: string;
  starts_at: string;
  ends_at: string | null;
}

export function useEventActions(communityId: string) {
  const qc = useQueryClient();
  const refresh = () =>
    qc.invalidateQueries({ queryKey: comKeys.events(communityId) });
  return {
    save: useMutation({
      mutationFn: async ({ id, ...e }: EventInput & { id?: string }) => {
        const t = sb().from("social_community_events");
        const { error } = id
          ? await t.update(e).eq("id", id)
          : await t.insert({ ...e, community_id: communityId });
        if (error) throw error;
      },
      onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await sb()
          .from("social_community_events")
          .delete()
          .eq("id", id);
        if (error) throw error;
      },
      onSettled: refresh,
    }),
    rsvp: useMutation({
      mutationFn: async ({
        id,
        going,
        userId,
      }: {
        id: string;
        going: boolean;
        userId: string;
      }) => {
        const t = sb().from("social_event_rsvps");
        const { error } = going
          ? await t.insert({ event_id: id })
          : await t.delete().eq("event_id", id).eq("user_id", userId);
        if (error) throw error;
      },
      onSettled: refresh,
    }),
  };
}
