"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { sb } from "./account";
import {
  type UploadedMedia,
  removeSocialMedia,
  uploadSocialMedia,
} from "./media";
import { profilesByIds } from "./stories";
import type { SocialProfile } from "./types";

/* --------------------------------- types -------------------------------- */

export interface InboxRow {
  conversation_id: string;
  kind: "direct" | "group";
  title: string | null;
  member_count: number;
  last_message_at: string;
  last_message_preview: string;
  last_sender_id: string | null;
  my_state: "active" | "request";
  my_role: "owner" | "admin" | "member";
  last_read_at: string;
  muted_until: string | null;
  other_id: string | null;
  other_last_read_at: string | null;
  unread: boolean;
  other: SocialProfile | null;
}

export interface ConvMember {
  conversation_id: string;
  user_id: string;
  role: "owner" | "admin" | "member";
  state: "active" | "request";
  last_read_at: string;
  cleared_at: string | null;
  muted_until: string | null;
  joined_at: string;
  profile: SocialProfile | null;
}

export interface Conversation {
  id: string;
  kind: "direct" | "group";
  title: string | null;
  member_count: number;
  created_by: string | null;
  last_message_at: string;
  members: ConvMember[];
}

export interface Attachment {
  path: string;
  mime: string;
  size?: number;
  name?: string;
  width?: number;
  height?: number;
  duration?: number;
}

export type MessageKind =
  | "text"
  | "image"
  | "file"
  | "voice"
  | "story_reply"
  | "system";

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  kind: MessageKind;
  body: string;
  attachment: Attachment | null;
  reply_to: string | null;
  story_id: string | null;
  flags: string[];
  hidden: boolean;
  deleted_at: string | null;
  created_at: string;
  /** client only: still sending */
  pending?: boolean;
}

export interface MessagePage {
  messages: Message[];
  reactions: Record<string, { user_id: string; emoji: string }[]>;
  replies: Record<string, Message>;
  next: string | null;
}

export const MESSAGE_EMOJIS = ["👍", "❤️", "😂", "😮", "🔥", "🙏"] as const;
const PAGE = 40;

export const msgKeys = {
  inbox: (requests: boolean) =>
    ["social", "conversations", requests ? "requests" : "chats"] as const,
  conv: (id: string) => ["social", "conversation", id] as const,
  messages: (id: string) => ["social", "conversation", id, "messages"] as const,
};

/* --------------------------------- inbox -------------------------------- */

export function useInbox(requests: boolean) {
  return useInfiniteQuery({
    queryKey: msgKeys.inbox(requests),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await sb().rpc("social_inbox", {
        p_requests: requests,
        p_before: pageParam,
        p_lim: 30,
      });
      if (error) throw error;
      const rows = (data ?? []) as Omit<InboxRow, "other">[];
      const people = await profilesByIds(
        rows.map((r) => r.other_id).filter((x): x is string => !!x),
      );
      return rows.map((r) => ({
        ...r,
        other: r.other_id ? (people.get(r.other_id) ?? null) : null,
      }));
    },
    getNextPageParam: (last) =>
      last.length === 30 ? last[last.length - 1].last_message_at : null,
  });
}

export const convTitle = (
  c: { kind: string; title: string | null },
  other: SocialProfile | null | undefined,
) =>
  c.kind === "group"
    ? (c.title ?? "Grupo")
    : (other?.display_name ?? "Usuario no disponible");

/* ------------------------------ conversation ----------------------------- */

export function useConversation(id: string) {
  return useQuery({
    queryKey: msgKeys.conv(id),
    queryFn: async (): Promise<Conversation | null> => {
      const c = sb();
      const [conv, members] = await Promise.all([
        c.from("social_conversations").select("*").eq("id", id).maybeSingle(),
        c
          .from("social_conversation_members")
          .select(
            "*, profile:social_profiles!social_conversation_members_user_id_fkey(*)",
          )
          .eq("conversation_id", id)
          .order("joined_at", { ascending: true }),
      ]);
      if (conv.error) throw conv.error;
      if (members.error) throw members.error;
      if (!conv.data) return null;
      return {
        ...(conv.data as Omit<Conversation, "members">),
        members: (members.data ?? []) as ConvMember[],
      };
    },
  });
}

async function loadMessages(
  id: string,
  before: string | null,
): Promise<MessagePage> {
  const c = sb();
  let q = c
    .from("social_messages")
    .select("*")
    .eq("conversation_id", id)
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q;
  if (error) throw error;
  const messages = (data ?? []) as Message[];
  const extra = await withExtras(messages);
  return {
    messages,
    ...extra,
    next:
      messages.length === PAGE
        ? messages[messages.length - 1].created_at
        : null,
  };
}

/** Reactions of the messages and the messages they reply to (when not on the page). */
async function withExtras(messages: Message[]) {
  const c = sb();
  const ids = messages.map((m) => m.id);
  const replyIds = [
    ...new Set(messages.map((m) => m.reply_to).filter((x): x is string => !!x)),
  ];
  const [rx, rp] = await Promise.all([
    ids.length
      ? c
          .from("social_message_reactions")
          .select("message_id, user_id, emoji")
          .in("message_id", ids)
      : Promise.resolve({ data: [], error: null }),
    replyIds.length
      ? c.from("social_messages").select("*").in("id", replyIds)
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
  for (const m of (rp.data ?? []) as Message[]) replies[m.id] = m;
  return { reactions, replies };
}

export function useMessages(id: string) {
  return useInfiniteQuery({
    queryKey: msgKeys.messages(id),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => loadMessages(id, pageParam),
    getNextPageParam: (last) => last.next,
    staleTime: Infinity,
  });
}

/** Puts a message (new or changed) into cached newest-first pages under `key`. */
export function upsertIn<M extends Message>(
  qc: QueryClient,
  key: readonly unknown[],
  m: M,
  extra?: Partial<Pick<MessagePage, "reactions" | "replies">>,
) {
  type P = {
    messages: M[];
    reactions: MessagePage["reactions"];
    replies: MessagePage["replies"];
  };
  const merge = (p: P, messages: M[]): P => {
    const reactions = { ...p.reactions };
    // a refresh brings the full reaction list of this message, also when it is now empty
    if (extra) reactions[m.id] = extra.reactions?.[m.id] ?? [];
    return {
      ...p,
      messages,
      reactions,
      replies: { ...p.replies, ...extra?.replies },
    };
  };
  qc.setQueryData<InfiniteData<P & { next: string | null }, string | null>>(
    key,
    (d) => {
      if (!d) return d;
      let found = false;
      const pages = d.pages.map((p) => {
        const i = p.messages.findIndex((x) => x.id === m.id);
        if (i < 0) return p;
        found = true;
        const messages = [...p.messages];
        messages[i] = m;
        return { ...p, ...merge(p, messages) };
      });
      if (found) return { ...d, pages };
      const [first, ...rest] = pages;
      const messages = [m, ...first.messages].sort((a, b) =>
        b.created_at.localeCompare(a.created_at),
      );
      return {
        ...d,
        pages: [{ ...first, ...merge(first, messages) }, ...rest],
      };
    },
  );
}

/** Removes a message from cached pages under `key`. */
export function dropIn(qc: QueryClient, key: readonly unknown[], id: string) {
  qc.setQueryData<InfiniteData<{ messages: Message[] }, string | null>>(
    key,
    (d) =>
      d
        ? {
            ...d,
            pages: d.pages.map((p) => ({
              ...p,
              messages: p.messages.filter((x) => x.id !== id),
            })),
          }
        : d,
  );
}

export function upsertMessage(
  qc: QueryClient,
  convId: string,
  m: Message,
  extra?: Partial<Pick<MessagePage, "reactions" | "replies">>,
) {
  upsertIn(qc, msgKeys.messages(convId), m, extra);
}

function dropMessage(qc: QueryClient, convId: string, id: string) {
  dropIn(qc, msgKeys.messages(convId), id);
}

async function fetchOne(id: string) {
  const { data, error } = await sb()
    .from("social_messages")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const m = data as Message;
  return { m, extra: await withExtras([m]) };
}

export async function refreshMessage(
  qc: QueryClient,
  convId: string,
  id: string,
) {
  const r = await fetchOne(id);
  if (r) upsertMessage(qc, convId, r.m, r.extra);
  else dropMessage(qc, convId, id);
  return r?.m ?? null;
}

/* --------------------------------- sending ------------------------------- */

export interface Outgoing {
  body?: string;
  kind?: "text" | "image" | "file" | "voice";
  file?: Blob & { name?: string };
  replyTo?: string | null;
}

export async function sendMessage(
  qc: QueryClient,
  userId: string,
  convId: string,
  out: Outgoing,
) {
  const kind = out.kind ?? "text";
  const temp: Message = {
    id: `tmp-${crypto.randomUUID()}`,
    conversation_id: convId,
    sender_id: userId,
    kind,
    body: out.body?.trim() ?? "",
    attachment: null,
    reply_to: out.replyTo ?? null,
    story_id: null,
    flags: [],
    hidden: false,
    deleted_at: null,
    created_at: new Date().toISOString(),
    pending: true,
  };
  upsertMessage(qc, convId, temp);
  let up: UploadedMedia | null = null;
  try {
    let attachment: Attachment | null = null;
    if (out.file) {
      up = await uploadSocialMedia(
        `dm/${userId}`,
        out.file,
        kind === "voice" ? ["audio"] : kind === "file" ? ["file"] : ["image"],
      );
      attachment = {
        path: up.path,
        mime: up.mime,
        size: up.size,
        name: out.file.name?.slice(0, 120),
        width: up.width,
        height: up.height,
        duration: up.duration,
      };
    }
    const { data, error } = await sb()
      .from("social_messages")
      .insert({
        conversation_id: convId,
        kind,
        body: temp.body,
        attachment,
        reply_to: temp.reply_to,
      })
      .select("*")
      .single();
    if (error) throw error;
    dropMessage(qc, convId, temp.id);
    upsertMessage(qc, convId, data as Message);
    void qc.invalidateQueries({ queryKey: ["social", "conversations"] });
    return data as Message;
  } catch (e) {
    dropMessage(qc, convId, temp.id);
    if (up) await removeSocialMedia([up.path]);
    throw e;
  }
}

/* ------------------------------- actions -------------------------------- */

export function useMessageActions(convId: string) {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: async (m: Message) => {
      const { error } = await sb().rpc("social_delete_message", { p_id: m.id });
      if (error) throw error;
      if (m.attachment?.path) void removeSocialMedia([m.attachment.path]);
    },
    onSuccess: (_d, m) => void refreshMessage(qc, convId, m.id),
  });
  const react = useMutation({
    mutationFn: async ({
      m,
      emoji,
      mine,
      userId,
    }: {
      m: Message;
      emoji: string | null;
      mine: string | null;
      userId: string;
    }) => {
      const t = () => sb().from("social_message_reactions");
      if (!emoji) {
        const { error } = await t()
          .delete()
          .eq("message_id", m.id)
          .eq("user_id", userId);
        if (error) throw error;
      } else if (mine) {
        const { error } = await t()
          .update({ emoji })
          .eq("message_id", m.id)
          .eq("user_id", userId);
        if (error) throw error;
      } else {
        const { error } = await t().insert({ message_id: m.id, emoji });
        if (error) throw error;
      }
    },
    onSettled: (_d, _e, v) => void refreshMessage(qc, convId, v.m.id),
  });
  return { remove, react };
}

export function useConvActions(convId: string) {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: msgKeys.conv(convId), exact: true });
    void qc.invalidateQueries({ queryKey: ["social", "conversations"] });
    void qc.invalidateQueries({ queryKey: ["social", "unread"] });
  };
  const rpc = (fn: string, args: Record<string, unknown>) => async () => {
    const { error } = await sb().rpc(fn, args);
    if (error) throw error;
  };
  const updateMine = async (
    userId: string,
    patch: { muted_until?: string | null; cleared_at?: string | null },
  ) => {
    const { error } = await sb()
      .from("social_conversation_members")
      .update(patch)
      .eq("conversation_id", convId)
      .eq("user_id", userId);
    if (error) throw error;
  };
  return {
    accept: useMutation({
      mutationFn: rpc("social_accept_request", { p_conv: convId }),
      onSettled: refresh,
    }),
    mute: useMutation({
      mutationFn: ({
        userId,
        until,
      }: {
        userId: string;
        until: string | null;
      }) => updateMine(userId, { muted_until: until }),
      onSettled: refresh,
    }),
    clear: useMutation({
      mutationFn: ({ userId }: { userId: string }) =>
        updateMine(userId, { cleared_at: new Date().toISOString() }),
      onSettled: () => {
        refresh();
        qc.removeQueries({ queryKey: msgKeys.messages(convId) });
      },
    }),
    leave: useMutation({
      mutationFn: async ({ userId }: { userId: string }) => {
        const { error } = await sb()
          .from("social_conversation_members")
          .delete()
          .eq("conversation_id", convId)
          .eq("user_id", userId);
        if (error) throw error;
      },
      onSettled: refresh,
    }),
    rename: useMutation({
      mutationFn: (title: string) =>
        rpc("social_group_rename", { p_conv: convId, p_title: title })(),
      onSettled: refresh,
    }),
    add: useMutation({
      mutationFn: (ids: string[]) =>
        rpc("social_group_add", { p_conv: convId, p_members: ids })(),
      onSettled: refresh,
    }),
    removeMember: useMutation({
      mutationFn: (id: string) =>
        rpc("social_group_remove", { p_conv: convId, p_user: id })(),
      onSettled: refresh,
    }),
    setRole: useMutation({
      mutationFn: ({ id, role }: { id: string; role: "admin" | "member" }) =>
        rpc("social_group_set_role", {
          p_conv: convId,
          p_user: id,
          p_role: role,
        })(),
      onSettled: refresh,
    }),
  };
}

/**
 * Mirrors the server rules of social_start_direct, so "message" buttons only show when they
 * can work (the server still decides; this only avoids dead buttons).
 */
export function canMessage(
  meProtected: boolean,
  p: Pick<SocialProfile, "dm_policy">,
  r: { following: string; followsMe: boolean; blocked: boolean } | undefined,
) {
  if (!r || r.blocked) return false;
  const mutual = r.followsMe && r.following === "accepted";
  if (meProtected) return mutual;
  return (
    p.dm_policy === "everyone" ||
    (p.dm_policy === "following" && r.followsMe) ||
    (p.dm_policy === "mutual" && mutual)
  );
}

export async function startDirect(userId: string) {
  const { data, error } = await sb().rpc("social_start_direct", {
    p_user: userId,
  });
  if (error) throw error;
  return data as string;
}

export async function createGroup(title: string, members: string[]) {
  const { data, error } = await sb().rpc("social_create_group", {
    p_title: title,
    p_members: members,
  });
  if (error) throw error;
  return data as string;
}

export async function replyToStory(storyId: string, body: string) {
  const { data, error } = await sb().rpc("social_reply_story", {
    p_story: storyId,
    p_body: body,
  });
  if (error) throw error;
  return data as string;
}

export function useSearchMessages(convId: string, q: string) {
  const term = q.trim();
  return useQuery({
    queryKey: ["social", "conversation", convId, "search", term],
    enabled: term.length >= 2,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_messages")
        .select("*")
        .eq("conversation_id", convId)
        .is("deleted_at", null)
        .ilike("body", `%${term.replace(/[%_\\]/g, (c) => "\\" + c)}%`)
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data ?? []) as Message[];
    },
  });
}

/* -------------------------------- realtime ------------------------------- */

export type LinkState = "connecting" | "live" | "offline";

/**
 * Live updates of an open chat over the private "conv:<id>" channel: new and deleted
 * messages, reactions, read receipts and typing. Reconnects on its own; after a
 * reconnection the chat is refreshed to pick up anything missed.
 */
export function useConversationLive(convId: string, userId: string) {
  const qc = useQueryClient();
  const [state, setState] = useState<LinkState>("connecting");
  const [typing, setTyping] = useState<Record<string, number>>({});
  const channel = useRef<ReturnType<ReturnType<typeof sb>["channel"]> | null>(
    null,
  );
  const lastTyping = useRef(0);
  const wasLive = useRef(false);

  useEffect(() => {
    const c = sb();
    let cancelled = false;
    void (async () => {
      await c.realtime.setAuth();
      if (cancelled) return;
      const ch = c
        .channel(`conv:${convId}`, { config: { private: true } })
        .on("broadcast", { event: "message" }, (p) => {
          const id = (p.payload as { id?: string })?.id;
          if (id)
            void refreshMessage(qc, convId, id).then((m) => {
              // member changes come with a system note; a reply can also accept a request
              const conv = qc.getQueryData<Conversation | null>(
                msgKeys.conv(convId),
              );
              if (
                m?.kind === "system" ||
                conv?.members.some((x) => x.state === "request")
              )
                void qc.invalidateQueries({
                  queryKey: msgKeys.conv(convId),
                  exact: true,
                });
            });
          void qc.invalidateQueries({ queryKey: ["social", "conversations"] });
        })
        .on("broadcast", { event: "message_update" }, (p) => {
          const id = (p.payload as { id?: string })?.id;
          if (id) void refreshMessage(qc, convId, id);
        })
        .on("broadcast", { event: "reaction" }, (p) => {
          const id = (p.payload as { message_id?: string })?.message_id;
          if (id) void refreshMessage(qc, convId, id);
        })
        .on(
          "broadcast",
          { event: "read" },
          () =>
            void qc.invalidateQueries({
              queryKey: msgKeys.conv(convId),
              exact: true,
            }),
        )
        .on("broadcast", { event: "typing" }, (p) => {
          const who = (p.payload as { user_id?: string })?.user_id;
          if (who && who !== userId)
            setTyping((t) => ({ ...t, [who]: Date.now() }));
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setState("live");
            if (wasLive.current) {
              void qc.invalidateQueries({ queryKey: msgKeys.messages(convId) });
              void qc.invalidateQueries({
                queryKey: msgKeys.conv(convId),
                exact: true,
              });
            }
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
  }, [convId, userId, qc]);

  // typing indicators fade after 4 s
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

export async function markRead(convId: string) {
  await sb().rpc("social_mark_read", { p_conv: convId });
}
