"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sb } from "./account";

/**
 * Challenges reward constancy and learning: a daily check-in with an optional private note.
 * Points come only from taking part, never from money or trading results (migration 0011).
 */

export type ChallengeKind = "journal" | "study" | "backtesting" | "discipline";

export interface Challenge {
  id: string;
  title: string;
  description: string;
  kind: ChallengeKind;
  days: 7 | 14 | 21 | 30;
  daily_prompt: string;
  official: boolean;
  created_by: string | null;
  participants_count: number;
  completions_count: number;
  flags: string[];
  hidden: boolean;
  created_at: string;
}

export interface Participation {
  challenge_id: string;
  user_id: string;
  tz: string;
  joined_at: string;
  checkins: number;
  points: number;
  streak: number;
  best_streak: number;
  last_day: number;
  completed_at: string | null;
}

export interface Checkin {
  day: number;
  note: string;
  created_at: string;
}

export interface LeaderRow {
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  points: number;
  checkins: number;
  completed: boolean;
  is_me: boolean;
  /** shared by ties */
  rank: number;
}

export interface Badge {
  id: string;
  badge: string;
  source_id: string | null;
  label: string;
  earned_at: string;
}

export const KIND_LABEL: Record<ChallengeKind, string> = {
  journal: "Diario",
  study: "Estudio",
  backtesting: "Backtesting",
  discipline: "Disciplina",
};

export const DAY_OPTIONS = [7, 14, 21, 30] as const;

export const BADGE_INFO: Record<string, { title: string; hint: string }> = {
  primera_guia: {
    title: "Primera guía",
    hint: "Publicó su primera guía en Knowledge",
  },
  util_10: {
    title: "Aportación útil",
    hint: "Una aportación suya recibió 10 votos de «útil»",
  },
  respuesta_aceptada: {
    title: "Respuesta aceptada",
    hint: "Una de sus respuestas resolvió una pregunta",
  },
  reto_completado: {
    title: "Reto completado",
    hint: "Hizo el check-in en al menos el 80 % de los días de un reto",
  },
  constancia_7: {
    title: "Constancia",
    hint: "Hizo el check-in 7 días seguidos",
  },
};

/** Days with a check-in needed to complete a challenge (80 %, rounded up). */
export const neededDays = (days: number) => Math.ceil(days * 0.8);

/** Points of one check-in: 10, plus 5 with a note of 40 characters or more. */
export const checkinPoints = (note: string) =>
  10 + (note.trim().length >= 40 ? 5 : 0);

const ymd = (d: Date, tz: string) => {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
};

/** Day of the challenge for a participant (day 1 is the day they joined), in their time zone. */
export function challengeDay(
  p: Pick<Participation, "joined_at" | "tz">,
  now: number,
) {
  const a = Date.parse(ymd(new Date(p.joined_at), p.tz));
  const b = Date.parse(ymd(new Date(now), p.tz));
  return Math.round((b - a) / 86400e3) + 1;
}

/** The ones still going on: neither completed nor past their last day. */
export const activeChallenges = (list: (Participation & { challenge: Challenge | null })[] | undefined, now: number) =>
  (list ?? []).filter((p) => !p.completed_at && p.challenge && challengeDay(p, now) <= p.challenge.days).length;

export const localTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

export const chKeys = {
  all: ["social", "challenges"] as const,
  list: ["social", "challenges", "list"] as const,
  mine: (u: string) => ["social", "challenges", "mine", u] as const,
  one: (id: string) => ["social", "challenges", "one", id] as const,
  me: (id: string, u: string) => ["social", "challenges", "me", id, u] as const,
  checkins: (id: string, u: string) =>
    ["social", "challenges", "checkins", id, u] as const,
  board: (id: string | null) => ["social", "challenges", "board", id] as const,
  badges: (u: string) => ["social", "badges", u] as const,
};

export function useChallenges() {
  return useQuery({
    queryKey: chKeys.list,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_challenges")
        .select("*")
        .order("official", { ascending: false })
        .order("participants_count", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return (data ?? []) as Challenge[];
    },
  });
}

/** My challenges with their progress, newest first. */
export function useMyChallenges(userId: string) {
  return useQuery({
    queryKey: chKeys.mine(userId),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_challenge_participants")
        .select("*, challenge:social_challenges(*)")
        .eq("user_id", userId)
        .order("joined_at", { ascending: false })
        .limit(30);
      if (error) throw error;
      return (
        (data ?? []) as (Participation & {
          challenge: Challenge | null;
        })[]
      ).filter((p) => p.challenge);
    },
  });
}

export function useChallenge(id: string) {
  return useQuery({
    queryKey: chKeys.one(id),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_challenges")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as Challenge | null;
    },
  });
}

export function useMyParticipation(id: string, userId: string) {
  return useQuery({
    queryKey: chKeys.me(id, userId),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_challenge_participants")
        .select("*")
        .eq("challenge_id", id)
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return data as Participation | null;
    },
  });
}

export function useMyCheckins(id: string, userId: string, enabled: boolean) {
  return useQuery({
    queryKey: chKeys.checkins(id, userId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_challenge_checkins")
        .select("day, note, created_at")
        .eq("challenge_id", id)
        .eq("user_id", userId)
        .order("day");
      if (error) throw error;
      return (data ?? []) as Checkin[];
    },
  });
}

/** Leaderboard of one challenge, or of the last 30 days across all of them (null). */
export function useLeaderboard(id: string | null, limit = 20) {
  return useQuery({
    queryKey: chKeys.board(id),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await sb().rpc("social_challenge_leaderboard", {
        p_challenge: id,
        p_lim: limit,
      });
      if (error) throw error;
      return (data ?? []) as LeaderRow[];
    },
  });
}

export function useBadges(userId: string, enabled = true) {
  return useQuery({
    queryKey: chKeys.badges(userId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_badges")
        .select("id, badge, source_id, label, earned_at")
        .eq("user_id", userId)
        .order("earned_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as Badge[];
    },
  });
}

export interface ChallengeInput {
  title: string;
  description: string;
  kind: ChallengeKind;
  days: number;
  daily_prompt: string;
}

export function useChallengeActions(userId: string) {
  const qc = useQueryClient();
  const refresh = () => void qc.invalidateQueries({ queryKey: chKeys.all });

  const join = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_challenge_participants")
        .insert({ challenge_id: id, tz: localTimeZone() });
      if (error) throw error;
    },
    onSettled: refresh,
  });
  const leave = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_challenge_participants")
        .delete()
        .eq("challenge_id", id)
        .eq("user_id", userId);
      if (error) throw error;
    },
    onSettled: refresh,
  });
  const checkin = useMutation({
    mutationFn: async ({ id, note }: { id: string; note: string }) => {
      const { data, error } = await sb().rpc("social_challenge_checkin", {
        p_challenge: id,
        p_note: note.trim(),
      });
      if (error) throw error;
      return data as {
        day: number;
        points: number;
        streak: number;
        completed: boolean;
      };
    },
    onSettled: () => {
      refresh();
      void qc.invalidateQueries({ queryKey: chKeys.badges(userId) });
    },
  });
  const create = useMutation({
    mutationFn: async (input: ChallengeInput) => {
      const { data, error } = await sb()
        .from("social_challenges")
        .insert({
          title: input.title.trim(),
          description: input.description.trim(),
          kind: input.kind,
          days: input.days,
          daily_prompt: input.daily_prompt.trim(),
        })
        .select("id")
        .single();
      if (error) throw error;
      return data.id as string;
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await sb()
        .from("social_challenges")
        .delete()
        .eq("id", id)
        .select("id");
      if (error) throw error;
      // RLS keeps it when someone else has joined
      if (!data?.length) throw new Error("social:challenge_in_use");
    },
    onSettled: refresh,
  });
  return { join, leave, checkin, create, remove };
}
