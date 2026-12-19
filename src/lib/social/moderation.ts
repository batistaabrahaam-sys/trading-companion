"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { sb } from "./account";
import type { ReportReason, ReportTarget, SocialProfile } from "./types";

/** Moderation for the staff (migration 0013). Every call is refused for anyone else. */

export interface QueueItem {
  target_type: ReportTarget;
  target_id: string;
  reporters: number;
  reasons: ReportReason[];
  details: string[] | null;
  last_at: string;
  community_id: string | null;
  author_id: string | null;
  author_username: string | null;
  author_name: string | null;
  author_suspended_until: string | null;
  preview: string | null;
  href: string | null;
  is_hidden: boolean;
  can_hide: boolean;
  gone: boolean;
}

export type ModAction =
  | "dismiss"
  | "hide"
  | "restore"
  | "suspend"
  | "unsuspend";

export interface LogRow {
  id: string;
  target_type: ReportTarget;
  target_id: string;
  author_id: string | null;
  action: ModAction;
  suspend_days: number | null;
  note: string;
  reports: number;
  created_at: string;
  staff: Pick<SocialProfile, "id" | "username" | "display_name"> | null;
  author: Pick<SocialProfile, "id" | "username" | "display_name"> | null;
}

export const REASON_LABEL: Record<ReportReason, string> = {
  scam: "Estafa o fraude",
  misleading_profit: "Promesas de rentabilidad",
  impersonation: "Suplantación",
  harassment: "Acoso o insultos",
  minor_safety: "Seguridad de menores",
  spam: "Spam",
  inappropriate: "Contenido inapropiado",
  violence: "Violencia o autolesiones",
  other: "Otro motivo",
};

export const TARGET_LABEL: Record<ReportTarget, string> = {
  user: "Perfil",
  post: "Publicación",
  comment: "Comentario",
  message: "Mensaje privado",
  channel_message: "Mensaje de canal",
  community: "Comunidad",
  story: "Moment",
  knowledge: "Knowledge",
  answer: "Respuesta",
  live_room: "Sala en directo",
  challenge: "Reto",
};

export const ACTION_LABEL: Record<ModAction, string> = {
  dismiss: "Denuncias descartadas",
  hide: "Contenido ocultado",
  restore: "Contenido restaurado",
  suspend: "Cuenta suspendida",
  unsuspend: "Suspensión retirada",
};

export const SUSPEND_DAYS = [1, 7, 30, 365] as const;

const modKeys = {
  queue: ["social", "moderation", "queue"] as const,
  log: ["social", "moderation", "log"] as const,
};
const PAGE = 30;

export function useModerationQueue(enabled: boolean) {
  return useInfiniteQuery({
    queryKey: modKeys.queue,
    enabled,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      const { data, error } = await sb().rpc("social_moderation_queue", {
        p_offset: pageParam,
        p_lim: PAGE,
      });
      if (error) throw error;
      return (data ?? []) as QueueItem[];
    },
    getNextPageParam: (last, all) =>
      last.length === PAGE ? all.length * PAGE : undefined,
  });
}

export function useModerationLog(enabled: boolean) {
  return useQuery({
    queryKey: modKeys.log,
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_moderation_log")
        .select(
          "*, staff:social_profiles!social_moderation_log_staff_id_fkey(id, username, display_name), author:social_profiles!social_moderation_log_author_id_fkey(id, username, display_name)",
        )
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as LogRow[];
    },
  });
}

export function useModerate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: {
      type: ReportTarget;
      target: string;
      action: ModAction;
      note?: string;
      days?: number;
    }) => {
      const { error } = await sb().rpc("social_moderate", {
        p_type: a.type,
        p_target: a.target,
        p_action: a.action,
        p_note: a.note ?? "",
        p_days: a.days ?? null,
      });
      if (error) throw error;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: modKeys.queue });
      void qc.invalidateQueries({ queryKey: modKeys.log });
    },
  });
}
