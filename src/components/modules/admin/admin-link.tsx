"use client";

import Link from "next/link";
import { ArrowRight, UsersRound } from "lucide-react";
import { canAdmin, useMyRole } from "@/lib/roles";

/** Way into the panel, for the founders only. The database checks it again. */
export function AdminCard() {
  if (!canAdmin(useMyRole())) return null;
  return (
    <Link href="/app/admin" className="glass group flex items-center gap-4 p-4 hover:border-accent/30 sm:p-5">
      <span className="grid size-10 place-items-center rounded-xl border border-white/8 bg-white/[0.04] text-accent">
        <UsersRound className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[15px] font-semibold">Panel de administrador</p>
        <p className="text-xs text-muted">Personas de la app, su tipo y su actividad.</p>
      </div>
      <ArrowRight className="size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
    </Link>
  );
}
