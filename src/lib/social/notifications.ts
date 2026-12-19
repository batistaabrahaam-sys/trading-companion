"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { sb } from "./account";
import { profileHref } from "./format";
import type {
  NotificationType,
  SocialNotification,
  SocialProfile,
} from "./types";

const TEXT: Record<NotificationType, string> = {
  follow: "empezó a seguirte",
  follow_request: "quiere seguirte",
  follow_accept: "aceptó tu solicitud de seguimiento",
  like: "le gustó tu publicación",
  comment: "comentó tu publicación",
  reply: "respondió a tu comentario",
  repost: "compartió tu publicación",
  mention: "te mencionó",
  message_request: "quiere enviarte un mensaje",
  group_invite: "te añadió a un grupo",
  community_invite: "te invitó a una comunidad",
  community_request: "pidió unirse a tu comunidad",
  community_accept: "aceptó tu solicitud para unirte a la comunidad",
  community: "publicó en una comunidad",
  event: "creó un evento",
  challenge: "se unió a tu reto",
  badge: "Has conseguido una insignia",
  story_reaction: "reaccionó a tu Moment",
  story_reply: "respondió a tu Moment",
  answer: "respondió a tu pregunta",
  live: "abrió una sala en directo",
  moderation: "Aviso de moderación",
};

export const notificationText = (t: NotificationType) => TEXT[t] ?? "";

/** Where a notification leads. */
export function notificationHref(
  n: SocialNotification,
  actor: SocialProfile | null,
): string | null {
  const e = n.entity ?? {};
  if (e.post_id) return `/app/social/post/${e.post_id}`;
  if (e.conversation_id) return `/app/social/messages/${e.conversation_id}`;
  if (e.community_slug)
    return `/app/social/communities/${e.community_slug}${e.event_id ? "?tab=events" : ""}`;
  if (e.challenge_id) return `/app/social/challenges/${e.challenge_id}`;
  if (n.type === "badge") return "/app/social/profile";
  if (e.entry_id) return `/app/social/knowledge/${e.entry_id}`;
  if (e.room_id) return `/app/social/live/${e.room_id}`;
  if (e.story_id) return `/app/social/moments`;
  if (actor) return profileHref(actor.username);
  return null;
}

export type NotificationRow = SocialNotification & {
  actor: SocialProfile | null;
};
const PAGE = 25;

export function useNotifications(unreadOnly: boolean) {
  return useInfiniteQuery({
    queryKey: ["social", "notifications", unreadOnly ? "unread" : "all"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      let q = sb()
        .from("social_notifications")
        .select(
          "*, actor:social_profiles!social_notifications_actor_id_fkey(*)",
        )
        .order("created_at", { ascending: false })
        .limit(PAGE);
      if (unreadOnly) q = q.is("read_at", null);
      if (pageParam) q = q.lt("created_at", pageParam);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as NotificationRow[];
    },
    getNextPageParam: (last) =>
      last.length === PAGE ? last[last.length - 1].created_at : null,
  });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[] | "all") => {
      let q = sb()
        .from("social_notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null);
      if (ids !== "all") q = q.in("id", ids);
      const { error } = await q;
      if (error) throw error;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["social", "notifications"] });
      void qc.invalidateQueries({ queryKey: ["social", "unread"] });
    },
  });
}

export function useDeleteNotification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_notifications")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["social", "notifications"] });
      void qc.invalidateQueries({ queryKey: ["social", "unread"] });
    },
  });
}

/** Notification categories the user can switch off (stored in social_private.notif_prefs). */
export const NOTIF_PREFS: { key: NotificationType[]; label: string }[] = [
  {
    key: ["follow", "follow_request", "follow_accept"],
    label: "Seguidores y solicitudes",
  },
  { key: ["like", "repost"], label: "Me gusta y publicaciones compartidas" },
  {
    key: ["comment", "reply", "mention", "answer"],
    label: "Comentarios, respuestas y menciones",
  },
  {
    key: ["message_request", "group_invite"],
    label: "Solicitudes de mensaje y grupos",
  },
  {
    key: [
      "community_invite",
      "community_request",
      "community_accept",
      "community",
    ],
    label: "Actividad en comunidades",
  },
  { key: ["event", "live"], label: "Eventos y salas en directo" },
  { key: ["challenge", "badge"], label: "Retos e insignias" },
  {
    key: ["story_reaction", "story_reply"],
    label: "Reacciones y respuestas a tus Moments",
  },
];
