"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sb } from "./account";
import type { SocialProfile } from "./types";

/** Live Rooms: voice rooms served by LiveKit (migration 0012, /api/social/live/*). */

export type RoomStatus = "scheduled" | "live" | "ended";
export type RoomVisibility = "public" | "followers" | "community";
export type LiveRole = "host" | "speaker" | "listener";

export interface LiveRoom {
  id: string;
  host_id: string;
  title: string;
  description: string;
  topic: string | null;
  visibility: RoomVisibility;
  community_id: string | null;
  status: RoomStatus;
  scheduled_for: string | null;
  started_at: string | null;
  ended_at: string | null;
  max_speakers: number;
  max_listeners: number;
  participants_count: number;
  flags: string[];
  hidden: boolean;
  created_at: string;
  host: SocialProfile | null;
  community: { id: string; slug: string; name: string } | null;
}

export interface LiveParticipant {
  room_id: string;
  user_id: string;
  role: LiveRole;
  hand_raised: boolean;
  joined_at: string;
  profile: SocialProfile | null;
}

export const VISIBILITY_LABEL: Record<RoomVisibility, string> = {
  public: "Pública",
  followers: "Seguidores",
  community: "Comunidad",
};

const ROOM =
  "*, host:social_profiles!social_live_rooms_host_id_fkey(*), community:social_communities!social_live_rooms_community_id_fkey(id, slug, name)";

export const liveKeys = {
  all: ["social", "live"] as const,
  status: ["social", "live", "status"] as const,
  list: ["social", "live", "list"] as const,
  room: (id: string) => ["social", "live", "room", id] as const,
  people: (id: string) => ["social", "live", "people", id] as const,
};

/** Whether the server has LiveKit configured. The keys themselves never leave the server. */
export function useLiveConfigured() {
  return useQuery({
    queryKey: liveKeys.status,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const res = await fetch("/api/social/live/status", { cache: "no-store" });
      if (!res.ok) return false;
      return Boolean(
        ((await res.json()) as { configured?: boolean }).configured,
      );
    },
  });
}

/** Rooms on air and upcoming ones. */
export function useLiveRooms(enabled = true) {
  return useQuery({
    queryKey: liveKeys.list,
    enabled,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_live_rooms")
        .select(ROOM)
        .in("status", ["live", "scheduled"])
        .order("status", { ascending: true })
        .order("scheduled_for", { ascending: true, nullsFirst: true })
        .order("started_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as LiveRoom[];
    },
  });
}

export function useLiveRoom(id: string) {
  return useQuery({
    queryKey: liveKeys.room(id),
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_live_rooms")
        .select(ROOM)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as LiveRoom | null;
    },
  });
}

export function useLiveParticipants(roomId: string, enabled: boolean) {
  return useQuery({
    queryKey: liveKeys.people(roomId),
    enabled,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_live_participants")
        .select(
          "room_id, user_id, role, hand_raised, joined_at, profile:social_profiles!social_live_participants_user_id_fkey(*)",
        )
        .eq("room_id", roomId)
        .is("left_at", null)
        .order("joined_at")
        .limit(600);
      if (error) throw error;
      return (data ?? []) as unknown as LiveParticipant[];
    },
  });
}

/**
 * Room updates over Realtime (topic live:<room>): participants, roles, removals and the end.
 * `onMine` receives events that concern the signed-in user.
 */
export function useRoomTopic(
  roomId: string,
  userId: string,
  enabled: boolean,
  onMine: (
    e:
      | { type: "role"; role: LiveRole }
      | { type: "removed" }
      | { type: "ended" },
  ) => void,
) {
  const qc = useQueryClient();
  const cb = useRef(onMine);
  useEffect(() => {
    cb.current = onMine;
  });
  const [online, setOnline] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    const c = sb();
    let cancelled = false;
    let ch: ReturnType<typeof c.channel> | null = null;
    const refresh = () => {
      void qc.invalidateQueries({ queryKey: liveKeys.people(roomId) });
      void qc.invalidateQueries({ queryKey: liveKeys.room(roomId) });
    };
    void (async () => {
      await c.realtime.setAuth();
      if (cancelled) return;
      ch = c
        .channel(`live:${roomId}`, { config: { private: true } })
        .on("broadcast", { event: "participants" }, refresh)
        .on("broadcast", { event: "started" }, refresh)
        .on("broadcast", { event: "role" }, (p) => {
          refresh();
          const e = p.payload as { user_id?: string; role?: LiveRole };
          if (e.user_id === userId && e.role)
            cb.current({ type: "role", role: e.role });
        })
        .on("broadcast", { event: "removed" }, (p) => {
          refresh();
          if ((p.payload as { user_id?: string }).user_id === userId)
            cb.current({ type: "removed" });
        })
        .on("broadcast", { event: "ended" }, () => {
          refresh();
          cb.current({ type: "ended" });
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            setOnline(true);
            refresh();
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            setOnline(false);
          }
        });
    })();
    return () => {
      cancelled = true;
      if (ch) void c.removeChannel(ch);
    };
  }, [roomId, userId, enabled, qc]);
  return online;
}

export interface RoomInput {
  title: string;
  description: string;
  topic: string | null;
  visibility: RoomVisibility;
  community_id: string | null;
  scheduled_for: string | null;
  max_speakers: number;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `live:http_${res.status}`);
  return data;
}

export interface LiveToken {
  token: string;
  url: string;
  role: LiveRole;
  canPublish: boolean;
}
export const fetchLiveToken = (room: string) =>
  post<LiveToken>("/api/social/live/token", { room });

export function useLiveActions(roomId: string) {
  const qc = useQueryClient();
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: liveKeys.room(roomId) });
    void qc.invalidateQueries({ queryKey: liveKeys.people(roomId) });
    void qc.invalidateQueries({ queryKey: liveKeys.list });
  };
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await sb().rpc(fn, args);
    if (error) throw error;
    return data as unknown;
  };
  const join = useMutation({
    mutationFn: async () =>
      (await rpc("social_live_join", { p_room: roomId })) as LiveRole,
    onSettled: refresh,
  });
  const leave = useMutation({
    mutationFn: () => rpc("social_live_leave", { p_room: roomId }),
    onSettled: refresh,
  });
  const start = useMutation({
    mutationFn: () => rpc("social_live_start", { p_room: roomId }),
    onSettled: refresh,
  });
  const hand = useMutation({
    mutationFn: (raised: boolean) =>
      rpc("social_live_hand", { p_room: roomId, p_raised: raised }),
    onSettled: refresh,
  });
  /** Host actions go through the server so LiveKit applies them too. */
  const moderate = useMutation({
    mutationFn: (
      a:
        | { action: "role"; user: string; role: "speaker" | "listener" }
        | { action: "remove"; user: string }
        | { action: "end" },
    ) =>
      post<{ ok: boolean; livekit: string }>("/api/social/live/moderate", {
        room: roomId,
        ...a,
      }),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async () => {
      const { data, error } = await sb()
        .from("social_live_rooms")
        .delete()
        .eq("id", roomId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("social:forbidden");
    },
    onSettled: refresh,
  });
  return { join, leave, start, hand, moderate, remove };
}

export const pingRoom = async (roomId: string) => {
  const { data, error } = await sb().rpc("social_live_ping", {
    p_room: roomId,
  });
  if (error) throw error;
  return data as "live" | "ended" | "scheduled" | "left";
};

export function useCreateRoom() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: RoomInput) => {
      const { data, error } = await sb()
        .from("social_live_rooms")
        .insert({
          title: input.title.trim(),
          description: input.description.trim(),
          topic: input.topic,
          visibility: input.visibility,
          community_id:
            input.visibility === "community" ? input.community_id : null,
          scheduled_for: input.scheduled_for,
          max_speakers: input.max_speakers,
        })
        .select("id, status")
        .single();
      if (error) throw error;
      return data as { id: string; status: RoomStatus };
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: liveKeys.list }),
  });
}
