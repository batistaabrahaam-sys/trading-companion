"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MoreHorizontal, X } from "lucide-react";
import { dock, navItems, navTree, isActive, isGroup, type NavItem } from "@/lib/nav";
import { SOCIAL_DOCK, SOCIAL_EXTRA, SOCIAL_NAV, isSocialPath, socialActive } from "@/lib/social/nav";
import { useAppStore } from "@/lib/store";
import { useShowTrading } from "@/lib/store/hooks";
import { isTradingPath } from "@/lib/trading-mode";
import { EventDot } from "@/components/iglu/events";
import { useSocialBadges } from "@/lib/social/badges";
import { cn } from "@/lib/utils";

export function MobileDock() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const messages = useSocialBadges((s) => s.messages);
  // Inside Social Hub the dock switches to its sections; "Más" keeps a way back.
  const social = isSocialPath(pathname);
  const trading = useShowTrading();
  const chosen = useAppStore((s) => s.settings.dock);
  const DOCK = dock(trading, chosen);
  const NAV = navItems(trading);
  const NAV_TREE = navTree(trading);
  const active = social ? socialActive : isActive;
  const items = social ? SOCIAL_NAV.filter((n) => SOCIAL_DOCK.includes(n.href)) : DOCK.flatMap((h) => NAV.find((n) => n.href === h) ?? []);
  const rest = social ? [...SOCIAL_NAV, ...SOCIAL_EXTRA].filter((n) => !SOCIAL_DOCK.includes(n.href) && (trading || !isTradingPath(n.href))) : NAV.filter((n) => !DOCK.includes(n.href));
  const moreActive = rest.some((n) => active(pathname, n.href));
  // "Más" sheet keeps the same grouping as the desktop sidebar
  const sections: { label: string; items: NavItem[] }[] = social
    ? [
        { label: "Social Hub", items: rest },
        { label: "Penguin Companion", items: DOCK.flatMap((h) => NAV.find((n) => n.href === h) ?? []) },
      ]
    : [
        { label: "General", items: NAV_TREE.filter((e): e is NavItem => !isGroup(e) && !DOCK.includes(e.href)) },
        ...NAV_TREE.filter(isGroup).map((g) => ({ label: g.label, items: g.children })),
      ];
  const badge = (href: string) => (social && href === "/app/social/messages" ? messages : 0);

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
              className="tc-dock glass glass-floating fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 max-h-[70dvh] space-y-3 overflow-y-auto !rounded-3xl p-3 lg:hidden"
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
            >
              {sections.map((sec) => (
                <div key={sec.label}>
                  <p className="px-1 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-muted/70 uppercase">{sec.label}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {sec.items.map((n) => {
                      const Icon = n.icon;
                      const on = active(pathname, n.href);
                      return (
                        <Link
                          key={n.href}
                          href={n.href}
                          onClick={() => setOpen(false)}
                          data-tour={n.tour ? `${n.tour}-sheet` : undefined}
                          className={cn(
                            "relative flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-medium",
                            on ? "border-accent/30 bg-accent/10 text-accent" : "border-white/6 bg-white/[0.03] text-muted",
                          )}
                        >
                          <Icon className="size-5" />
                          {n.short}
                          <EventDot hrefs={[n.href]} className="absolute top-2 right-2" />
                        </Link>
                      );
                    })}
                  </div>
                </div>
              ))}
            </motion.nav>
          </>
        )}
      </AnimatePresence>

      <nav
        aria-label="Navegación"
        className="tc-dock glass glass-floating fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex h-16 items-stretch justify-around !rounded-[1.4rem] px-1 lg:hidden"
      >
        {items.map((n) => {
          const Icon = n.icon;
          const on = active(pathname, n.href);
          const count = badge(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={on ? "page" : undefined}
              aria-label={count ? `${n.short} (${count} sin leer)` : undefined}
              data-tour={n.tour}
              className={cn("relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium", on ? "text-accent" : "text-muted")}
            >
              {count > 0 && (
                <span className="absolute top-1.5 left-1/2 ml-1.5 grid min-w-4 place-items-center rounded-full bg-accent px-1 text-[9.5px] font-bold text-black">
                  {count > 99 ? "99+" : count}
                </span>
              )}
              {on && (
                <motion.span
                  layoutId="dock-active"
                  className="absolute top-0 h-0.5 w-8 rounded-full bg-accent shadow-[0_0_12px_rgb(var(--accent))]"
                  transition={{ type: "spring", stiffness: 500, damping: 36 }}
                />
              )}
              <Icon className="size-5" />
              <span className="max-w-full truncate px-0.5">{n.short}</span>
              <EventDot hrefs={[n.href]} className="absolute top-2.5 left-1/2 ml-3" />
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          data-tour="nav-more"
          className={cn("relative flex flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium", moreActive || open ? "text-accent" : "text-muted")}
        >
          {open ? <X className="size-5" /> : <MoreHorizontal className="size-5" />}
          Más
          {!open && <EventDot hrefs={rest.map((n) => n.href)} className="absolute top-2.5 left-1/2 ml-3" />}
        </button>
      </nav>
    </>
  );
}
