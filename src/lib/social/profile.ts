"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { downscaleImage } from "@/lib/image-tools";
import { ACCOUNT_KEY, sb } from "./account";
import {
  MediaError,
  kindOf,
  removeSocialMedia,
  uploadSocialMedia,
} from "./media";
import type { Collection, DmPolicy, SocialProfile, Visibility } from "./types";

export interface ProfilePatch {
  username?: string;
  display_name?: string;
  bio?: string;
  interests?: string[];
  visibility?: Visibility;
  dm_policy?: DmPolicy;
}

/** Avatars are stored at 512 px and banners at 1600 px, as WebP. */
export async function uploadProfileImage(
  userId: string,
  file: File,
  kind: "avatar" | "banner",
) {
  if (kindOf(file) !== "image")
    throw new MediaError("Elige una imagen JPG, PNG, WebP o GIF.");
  const img = await downscaleImage(file, kind === "avatar" ? 512 : 1600, {
    webp: 0.86,
    jpeg: 0.86,
  });
  if (!img) throw new MediaError("No se pudo leer la imagen.");
  const up = await uploadSocialMedia(`profiles/${userId}`, img.blob, ["image"]);
  return up.path;
}

/** Saves profile fields and swaps pictures. Old files are removed once the profile points to the new ones. */
export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      patch,
      avatar,
      banner,
      current,
    }: {
      userId: string;
      patch: ProfilePatch;
      /** File to upload, null to remove, undefined to keep. */
      avatar?: File | null;
      banner?: File | null;
      current: SocialProfile;
    }) => {
      const uploaded: string[] = [];
      try {
        const row: Record<string, unknown> = { ...patch };
        if (avatar)
          uploaded.push(
            (row.avatar_path = await uploadProfileImage(
              userId,
              avatar,
              "avatar",
            )) as string,
          );
        else if (avatar === null) row.avatar_path = null;
        if (banner)
          uploaded.push(
            (row.banner_path = await uploadProfileImage(
              userId,
              banner,
              "banner",
            )) as string,
          );
        else if (banner === null) row.banner_path = null;
        const { data, error } = await sb()
          .from("social_profiles")
          .update(row)
          .eq("id", userId)
          .select("*")
          .single();
        if (error) throw error;
        const stale = [
          avatar !== undefined ? current.avatar_path : null,
          banner !== undefined ? current.banner_path : null,
        ].filter((p): p is string => !!p);
        if (stale.length) void removeSocialMedia(stale);
        return data as SocialProfile;
      } catch (e) {
        if (uploaded.length) await removeSocialMedia(uploaded);
        throw e;
      }
    },
    onSuccess: (p) => {
      void qc.invalidateQueries({ queryKey: ACCOUNT_KEY });
      void qc.invalidateQueries({ queryKey: ["social", "profile"] });
      void qc.invalidateQueries({ queryKey: ["social", "posts"] });
      qc.setQueryData(["social", "profile", "name", p.username], p);
    },
  });
}

export async function usernameAvailable(name: string, mine: string) {
  if (name === mine) return true;
  const { data, error } = await sb()
    .from("social_profiles")
    .select("id")
    .eq("username", name)
    .maybeSingle();
  if (error) throw error;
  return !data;
}

export function useCollections(ownerId: string) {
  return useQuery({
    queryKey: ["social", "collections", ownerId],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_collections")
        .select("*")
        .eq("owner_id", ownerId)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Collection[];
    },
  });
}

export function useCollection(id: string) {
  return useQuery({
    queryKey: ["social", "collection", id],
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_collections")
        .select("*, owner:social_profiles!social_collections_owner_id_fkey(*)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as (Collection & { owner: SocialProfile | null }) | null;
    },
  });
}

export function useCollectionActions() {
  const qc = useQueryClient();
  const refresh = () =>
    void qc.invalidateQueries({ queryKey: ["social", "collection"] });
  const update = useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Partial<Pick<Collection, "title" | "description" | "is_public">>;
    }) => {
      const { error } = await sb()
        .from("social_collections")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: () => {
      refresh();
      void qc.invalidateQueries({ queryKey: ["social", "collections"] });
    },
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await sb()
        .from("social_collections")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: () =>
      void qc.invalidateQueries({ queryKey: ["social", "collections"] }),
  });
  return { update, remove };
}

const PREFS_KEY = ["social", "notif-prefs"] as const;

/** Notification switches: `{ type: false }` turns a type off. Missing keys are on. */
export function useNotifPrefs(userId: string) {
  return useQuery({
    queryKey: PREFS_KEY,
    queryFn: async () => {
      const { data, error } = await sb()
        .from("social_private")
        .select("notif_prefs")
        .eq("user_id", userId)
        .single();
      if (error) throw error;
      return (data.notif_prefs ?? {}) as Record<string, boolean>;
    },
  });
}

export function useSetNotifPrefs(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (prefs: Record<string, boolean>) => {
      const { error } = await sb()
        .from("social_private")
        .update({ notif_prefs: prefs })
        .eq("user_id", userId);
      if (error) throw error;
      return prefs;
    },
    onMutate: (prefs) => {
      const before = qc.getQueryData(PREFS_KEY);
      qc.setQueryData(PREFS_KEY, prefs);
      return { before };
    },
    onError: (_e, _p, ctx) => qc.setQueryData(PREFS_KEY, ctx?.before),
  });
}

/** Folders under which a member's own uploads live (see the Storage policies). */
export const OWN_FOLDERS = ["profiles", "posts", "stories", "dm"] as const;

/**
 * Leave Social Hub: removes your uploaded files, then your social profile and all its
 * content. Your Penguin Companion data (journal, tasks, settings...) is not touched.
 */
export async function leaveSocialHub(userId: string) {
  const c = sb();
  for (const top of OWN_FOLDERS) {
    const folder = `${top}/${userId}`;
    for (let round = 0; round < 50; round++) {
      const { data, error } = await c.storage
        .from("social")
        .list(folder, { limit: 100 });
      if (error || !data?.length) break;
      const paths = data.filter((f) => f.id).map((f) => `${folder}/${f.name}`);
      if (!paths.length) break;
      const removed = await c.storage.from("social").remove(paths);
      if (removed.error) break;
    }
  }
  const { error } = await c.rpc("social_leave");
  if (error) throw error;
}
