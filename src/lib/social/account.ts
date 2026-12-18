"use client";

import { createContext, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isMissingSchema } from "./errors";
import type { SocialMe, SocialProfile } from "./types";

export type SocialStatus =
  | "unconfigured"
  | "loading"
  | "signed-out"
  | "needs-migration"
  | "onboarding"
  | "ready"
  | "error";

export interface SocialAccount {
  userId: string;
  email: string | null;
  me: SocialMe;
  profile: SocialProfile | null;
}

export const ACCOUNT_KEY = ["social", "account"] as const;

/** Supabase client for Social Hub. Only call where `isSupabaseConfigured` is true. */
export function sb() {
  const c = getSupabase();
  if (!c) throw new Error("Supabase no está configurado");
  return c;
}

async function loadAccount(): Promise<SocialAccount | null> {
  const c = sb();
  const {
    data: { user },
  } = await c.auth.getUser();
  if (!user) return null;
  const me = await c.rpc("social_me");
  if (me.error) throw me.error;
  const flags = me.data as SocialMe;
  let profile: SocialProfile | null = null;
  if (flags.member) {
    const p = await c
      .from("social_profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    if (p.error) throw p.error;
    profile = p.data as SocialProfile;
  }
  return { userId: user.id, email: user.email ?? null, me: flags, profile };
}

export function useSocialAccount() {
  const q = useQuery({
    queryKey: ACCOUNT_KEY,
    queryFn: loadAccount,
    enabled: isSupabaseConfigured,
    staleTime: 5 * 60_000,
    retry: (n, e) => !isMissingSchema(e) && n < 2,
  });
  let status: SocialStatus;
  if (!isSupabaseConfigured) status = "unconfigured";
  else if (q.isPending) status = "loading";
  else if (q.isError)
    status = isMissingSchema(q.error) ? "needs-migration" : "error";
  else if (!q.data) status = "signed-out";
  else if (!q.data.profile) status = "onboarding";
  else status = "ready";
  return {
    status,
    account: q.data ?? null,
    error: q.error,
    refetch: q.refetch,
  };
}

export function useRefreshAccount() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ACCOUNT_KEY });
}

/** Available inside the Social Hub shell once the user has a profile. */
export interface SocialSession {
  userId: string;
  me: SocialMe;
  profile: SocialProfile;
}
export const SocialSessionContext = createContext<SocialSession | null>(null);

export function useSocial(): SocialSession {
  const s = useContext(SocialSessionContext);
  if (!s) throw new Error("useSocial outside the Social Hub shell");
  return s;
}
