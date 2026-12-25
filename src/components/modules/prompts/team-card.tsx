"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, MessagesSquare } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { useSyncStatus } from "@/lib/sync/status";

/** Link to the team's prompts, shown only to accounts in the team. */
export function TeamPromptsCard() {
  const email = useSyncStatus((s) => s.email);
  const [team, setTeam] = useState<string | null>(null);
  useEffect(() => {
    if (!email) return;
    let gone = false;
    void getSupabase()
      ?.from("app_team")
      .select("user_id")
      .maybeSingle()
      .then(({ data }) => !gone && setTeam(data ? email : null));
    return () => {
      gone = true;
    };
  }, [email]);
  if (!email || team !== email) return null;
  return (
    <Link href="/app/prompts" className="glass group flex items-center gap-4 p-4 hover:border-accent/30 sm:p-5">
      <span className="grid size-10 place-items-center rounded-xl border border-white/8 bg-white/[0.04] text-accent">
        <MessagesSquare className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[15px] font-semibold">Prompts del equipo</p>
        <p className="text-xs text-muted">Lo que publicas en el foro de Discord, con su prioridad.</p>
      </div>
      <ArrowRight className="size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
    </Link>
  );
}
