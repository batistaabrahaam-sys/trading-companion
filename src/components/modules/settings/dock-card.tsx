"use client";

import { useState } from "react";
import { MoreHorizontal, PanelBottom, RotateCcw } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useShowTrading } from "@/lib/store/hooks";
import { DOCK_SIZE, dock, navItems, placeInDock } from "@/lib/nav";
import { Button } from "@/components/ui/button";
import { GlassPanel, PanelHeader } from "@/components/ui/panel";
import { cn } from "@/lib/utils";

/** Chooses the pages of the bottom menu on phones: tap a place, then the page that goes there. */
export function DockCard() {
  const trading = useShowTrading();
  const chosen = useAppStore((s) => s.settings.dock);
  const setSettings = useAppStore((s) => s.setSettings);
  const [at, setAt] = useState(0);
  const pages = navItems(trading);
  const list = dock(trading, chosen);

  const put = (href: string) => {
    if (list[at] !== href) setSettings({ dock: placeInDock(list, at, href) });
    setAt((at + 1) % DOCK_SIZE);
  };

  return (
    <GlassPanel id="menu-inferior" data-testid="dock-card">
      <PanelHeader
        title="Menú de abajo"
        icon={<PanelBottom />}
        subtitle="En el teléfono"
        action={
          chosen ? (
            <Button size="sm" variant="ghost" onClick={() => { setSettings({ dock: null }); setAt(0); }}>
              <RotateCcw /> Restablecer
            </Button>
          ) : undefined
        }
      />
      <p className="mb-3 text-xs text-muted">Toca un lugar del menú y elige qué sección va ahí. El resto sigue en «Más».</p>
      <div role="radiogroup" aria-label="Lugar del menú" className="flex h-16 items-stretch rounded-[1.4rem] border border-white/10 bg-white/[0.03] p-1">
        {list.map((href, i) => {
          const page = pages.find((n) => n.href === href);
          if (!page) return null;
          const Icon = page.icon;
          return (
            <button
              key={i}
              type="button"
              role="radio"
              aria-checked={at === i}
              aria-label={`Lugar ${i + 1}: ${page.label}`}
              onClick={() => setAt(i)}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl border text-[10.5px] font-medium",
                at === i ? "border-accent/40 bg-accent/10 text-accent" : "border-transparent text-muted",
              )}
            >
              <Icon className="size-5" />
              <span className="max-w-full truncate px-0.5">{page.short}</span>
            </button>
          );
        })}
        <span className="flex min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium text-muted/50" aria-hidden>
          <MoreHorizontal className="size-5" />
          Más
        </span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-label={`Sección para el lugar ${at + 1}`}>
        {pages.map((n) => {
          const Icon = n.icon;
          const on = list.includes(n.href);
          return (
            <button
              key={n.href}
              type="button"
              aria-pressed={on}
              aria-label={n.label}
              onClick={() => put(n.href)}
              className={cn(
                "flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border px-1 py-2.5 text-xs font-medium",
                on ? "border-accent/30 bg-accent/10 text-accent" : "border-white/6 bg-white/[0.03] text-muted hover:text-fg",
              )}
            >
              <Icon className="size-5" />
              <span className="max-w-full truncate">{n.short}</span>
            </button>
          );
        })}
      </div>
    </GlassPanel>
  );
}
