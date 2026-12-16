"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MoreHorizontal, X } from "lucide-react";
import { DOCK, NAV, isActive } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function MobileDock() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => DOCK.includes(n.href));
  const rest = NAV.filter((n) => !DOCK.includes(n.href));
  const moreActive = rest.some((n) => isActive(pathname, n.href));

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            <motion.button
              aria-label="Cerrar menú"
              className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.nav
              aria-label="Más módulos"
              className="glass glass-strong fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 grid grid-cols-3 gap-2 !rounded-3xl p-3 lg:hidden"
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            >
              {rest.map((n) => {
                const Icon = n.icon;
                const active = isActive(pathname, n.href);
                return (
                  <Link
                    key={n.href}
                    href={n.href}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-medium",
                      active ? "border-accent/30 bg-accent/10 text-accent" : "border-white/6 bg-white/[0.03] text-muted",
                    )}
                  >
                    <Icon className="size-5" />
                    {n.short}
                  </Link>
                );
              })}
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      <nav
        aria-label="Navegación"
        className="glass glass-strong fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex h-16 items-stretch justify-around !rounded-[1.4rem] px-1 lg:hidden"
      >
        {items.map((n) => {
          const Icon = n.icon;
          const active = isActive(pathname, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={cn("relative flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium", active ? "text-accent" : "text-muted")}
            >
              {active && (
                <motion.span
                  layoutId="dock-active"
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-accent shadow-[0_0_12px_rgb(var(--accent))]"
                  transition={{ type: "spring", stiffness: 500, damping: 36 }}
                />
              )}
              <Icon className="size-5" />
              {n.short}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className={cn("relative flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium", moreActive || open ? "text-accent" : "text-muted")}
        >
          {open ? <X className="size-5" /> : <MoreHorizontal className="size-5" />}
          Más
        </button>
      </nav>
    </>
  );
}
