"use client";

import { Crown, Gem, ShieldCheck, Snowflake } from "lucide-react";
import { ROLE_LABEL, useRoleOf, type Role } from "@/lib/roles";
import { cn } from "@/lib/utils";

const STYLE: Record<Role, { icon: typeof Crown; className: string }> = {
  founder: { icon: Crown, className: "border-amber-400/40 bg-amber-400/12 text-amber-300 light:text-amber-700" },
  cofounder: { icon: Gem, className: "border-sky-400/40 bg-sky-400/12 text-sky-300 light:text-sky-700" },
  moderator: { icon: ShieldCheck, className: "border-emerald/40 bg-emerald/12 text-emerald" },
  user: { icon: Snowflake, className: "border-white/12 bg-white/[0.05] text-muted" },
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const { icon: Icon, className: look } = STYLE[role];
  return (
    <span data-testid="role-badge" className={cn("inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap", look, className)}>
      <Icon className="size-3" /> {ROLE_LABEL[role]}
    </span>
  );
}

export function RoleOf({ id, className }: { id: string; className?: string }) {
  const role = useRoleOf(id);
  return role && <RoleBadge role={role} className={className} />;
}
