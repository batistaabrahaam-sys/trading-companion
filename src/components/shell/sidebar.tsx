"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronRight, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { navTree, isActive, isGroup, type NavGroup, type NavItem } from "@/lib/nav";
import { Logo, LogoMark } from "@/components/brand";
import { useAppStore } from "@/lib/store";
import { useHydrated, useMediaQuery, useShowTrading } from "@/lib/store/hooks";
import { EventDot } from "@/components/iglu/events";
import { VoiceButton } from "@/components/voice/voice";
import { SyncBadge } from "./sync-badge";
import { cn } from "@/lib/utils";

function ItemLink({ item, active, compact, nested }: { item: NavItem; active: boolean; compact: boolean; nested?: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={compact ? item.label : undefined}
      title={compact ? item.label : undefined}
      data-tour={item.tour}
      className={cn(
        "group relative flex items-center gap-3 rounded-xl text-[13px] font-medium transition-colors",
        compact ? "mx-auto size-10 justify-center" : nested ? "h-9 pr-3 pl-10" : "h-10 px-3",
        active ? "text-fg" : "text-muted hover:text-fg",
      )}
    >
      {active && (
        <motion.span
          layoutId="nav-active"
          className="absolute inset-0 rounded-xl border border-accent/25 bg-gradient-to-r from-accent/[0.16] to-accent/[0.04] shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_0_24px_-8px_rgb(var(--accent)/0.7)]"
          transition={{ type: "spring", stiffness: 420, damping: 36 }}
        />
      )}
      {!nested || compact ? (
        <Icon className={cn("relative size-[18px] shrink-0", active ? "text-accent" : "group-hover:text-fg")} />
      ) : (
        <span className={cn("absolute left-[1.45rem] size-1.5 rounded-full", active ? "bg-accent shadow-[0_0_8px_rgb(var(--accent))]" : "bg-white/15")} />
      )}
      {!compact && <span className="relative truncate">{item.label}</span>}
      <EventDot hrefs={[item.href]} className={compact ? "absolute top-1 right-1" : "relative ml-auto"} />
    </Link>
  );
}

function Group({ group, pathname, compact }: { group: NavGroup; pathname: string; compact: boolean }) {
  const childActive = group.children.some((c) => isActive(pathname, c.href));
  const [open, setOpen] = useState(childActive);
  const expanded = open || childActive;
  const Icon = group.icon;
  if (compact) {
    return (
      <li data-tour={group.tour} className="space-y-0.5 border-y border-white/[0.04] py-1">
        {group.children.map((c) => (
          <ItemLink key={c.href} item={c} active={isActive(pathname, c.href)} compact />
        ))}
      </li>
    );
  }
  return (
    <li data-tour={group.tour}>
      <button
        type="button"
        onClick={() => setOpen(!expanded)}
        aria-expanded={expanded}
        className={cn("group flex h-10 w-full items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors", childActive ? "text-fg" : "text-muted hover:text-fg")}
      >
        <Icon className={cn("size-[18px] shrink-0", childActive ? "text-accent" : "group-hover:text-fg")} />
        <span className="flex-1 text-left">{group.label}</span>
        {!expanded && <EventDot hrefs={group.children.map((c) => c.href)} />}
        <ChevronRight className={cn("size-3.5 transition-transform", expanded && "rotate-90")} />
      </button>
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="space-y-0.5 overflow-hidden"
          >
            {group.children.map((c) => (
              <li key={c.href}>
                <ItemLink item={c} active={isActive(pathname, c.href)} compact={false} nested />
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
  );
}

export function Sidebar() {
  const trading = useShowTrading();
  const pathname = usePathname();
  const hydrated = useHydrated();
  const stored = useAppStore((s) => s.sidebarCollapsed);
  const setCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const wide = useMediaQuery("(min-width: 1280px)");
  // narrow laptops/tablets in landscape get the compact rail by default
  const compact = hydrated ? stored || !wide : false;

  return (
    <aside
      className={cn(
        "glass glass-premium sticky top-4 hidden h-[calc(100dvh-2rem)] shrink-0 flex-col !rounded-3xl p-3 transition-[width] duration-300 ease-out lg:flex",
        compact ? "w-[76px]" : "w-[248px]",
      )}
    >
      <Link href="/app" className={cn("pt-1.5 pb-5", compact ? "mx-auto" : "px-2")} aria-label="Inicio de Penguin Companion">
        {compact ? <LogoMark /> : <Logo />}
      </Link>
      <nav className="scrollbar-none flex-1 overflow-x-hidden overflow-y-auto" aria-label="Principal">
        <ul className="space-y-1">
          {navTree(trading).map((e) =>
            isGroup(e) ? (
              <Group key={e.id} group={e} pathname={pathname} compact={compact} />
            ) : (
              <li key={e.href}>
                <ItemLink item={e} active={isActive(pathname, e.href)} compact={compact} />
              </li>
            ),
          )}
        </ul>
      </nav>
      <div className={cn("mt-3 flex items-center gap-2 rounded-2xl border border-white/6 bg-white/[0.02]", compact ? "flex-col p-2" : "p-3")}>
        <div className="min-w-0 flex-1">
          <SyncBadge compact={compact} />
        </div>
        <VoiceButton />
        {wide && (
          <button
            type="button"
            onClick={() => setCollapsed(!stored)}
            aria-label={compact ? "Expandir menú" : "Contraer menú"}
            title={compact ? "Expandir menú" : "Contraer menú"}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg [&_svg]:size-4"
          >
            {compact ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
        )}
      </div>
    </aside>
  );
}
