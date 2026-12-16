"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { NAV, isActive } from "@/lib/nav";
import { Logo } from "@/components/brand";
import { SyncBadge } from "./sync-badge";
import { cn } from "@/lib/utils";

const GROUPS = [
  { id: "main", label: "Operativa" },
  { id: "reflect", label: "Enfoque y reflexión" },
  { id: "system", label: "Sistema" },
] as const;

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="glass sticky top-4 hidden h-[calc(100dvh-2rem)] w-64 shrink-0 flex-col !rounded-3xl p-3 lg:flex">
      <Link href="/" className="px-2 pt-1.5 pb-5" aria-label="Inicio de Trading Companion">
        <Logo />
      </Link>
      <nav className="scrollbar-none flex-1 space-y-5 overflow-y-auto" aria-label="Principal">
        {GROUPS.map((g) => (
          <div key={g.id}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted/60 uppercase">{g.label}</p>
            <ul className="space-y-0.5">
              {NAV.filter((n) => n.group === g.id).map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "group relative flex h-10 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors",
                        active ? "text-fg" : "text-muted hover:text-fg",
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="nav-active"
                          className="absolute inset-0 rounded-xl border border-accent/25 bg-accent/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_0_24px_-8px_rgb(var(--accent)/0.6)]"
                          transition={{ type: "spring", stiffness: 420, damping: 36 }}
                        />
                      )}
                      {active && <span className="absolute top-2.5 bottom-2.5 left-0 w-0.5 rounded-full bg-accent shadow-[0_0_10px_rgb(var(--accent))]" />}
                      <Icon className={cn("relative size-4.5", active ? "text-accent" : "group-hover:text-fg")} />
                      <span className="relative">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-3 rounded-2xl border border-white/6 bg-white/[0.02] p-3">
        <SyncBadge />
      </div>
    </aside>
  );
}
