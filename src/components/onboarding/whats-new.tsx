"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as D from "@radix-ui/react-dialog";
import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { isTradingPath } from "@/lib/trading-mode";
import { useHydrated, useShowTrading } from "@/lib/store/hooks";
import { Button } from "@/components/ui/button";
import { CURRENT_UPDATE, UPDATES } from "@/lib/updates";
import { cn } from "@/lib/utils";

/** Shows the card once per release, on the home page and never over the welcome tour. Ids sort by date, so a withdrawn release does not bring an older card back. */
export function WhatsNewHost() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const pending = useAppStore((s) => s.settings.tourDone && s.settings.seenUpdate < CURRENT_UPDATE);
  const setSettings = useAppStore((s) => s.setSettings);
  return <WhatsNewCard open={hydrated && pending && pathname === "/app"} onClose={() => setSettings({ seenUpdate: CURRENT_UPDATE })} />;
}

/** Opens the card again (Configuración). */
export function WhatsNewButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="glass" onClick={() => setOpen(true)}>
        <Sparkles /> Novedades
      </Button>
      <WhatsNewCard open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function WhatsNewCard({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/30 light:bg-slate-900/15 data-[state=closed]:animate-[overlay-out_.16s_ease-in_forwards] data-[state=open]:animate-[overlay-in_.2s_ease-out]" />
        <D.Content
          data-testid="whats-new"
          className="glass whats-new-glass fixed bottom-3 left-1/2 z-50 flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-md -translate-x-1/2 flex-col overflow-hidden p-0 outline-none sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 data-[state=open]:animate-[dialog-in_.28s_cubic-bezier(.2,.8,.2,1)] data-[state=closed]:animate-[dialog-out_.16s_ease-in_forwards]"
        >
          <Slides onClose={onClose} />
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function Slides({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const trading = useShowTrading();
  const list = UPDATES.filter((x) => trading || !isTradingPath(x.href));
  const u = list[i];
  const last = i === list.length - 1;
  return (
    <>
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <D.Title className="flex items-center gap-2 font-display text-base font-semibold">
          <Sparkles className="size-4 text-accent" /> Novedades
        </D.Title>
        <D.Close className="grid size-9 place-items-center rounded-full text-fg/80 hover:bg-white/10 hover:text-fg" aria-label="Cerrar">
          <X className="size-4" />
        </D.Close>
      </div>
      <div className="scrollbar-thin overflow-y-auto px-5 pb-5">
        <div className="relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/15">
          {/* all mounted: moving between them never flashes an empty frame */}
          {list.map((x, k) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={x.image} src={x.image} alt={k === i ? x.alt : ""} aria-hidden={k !== i} className={cn("absolute inset-0 size-full object-cover transition-opacity duration-300", k === i ? "opacity-100" : "opacity-0")} />
          ))}
        </div>
        <div aria-live="polite" className="min-h-32 pt-4">
          <h3 className="font-display text-lg font-semibold tracking-tight">{u.title}</h3>
          <D.Description className="mt-1 text-sm leading-relaxed text-fg/85">{u.body}</D.Description>
          <Link href={u.href} onClick={onClose} className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
            {u.cta} <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="text-xs text-fg/70 tabular-nums">
            {i + 1} de {list.length}
          </span>
          <div className="ml-auto flex gap-2">
            {i > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setI(i - 1)}>
                <ArrowLeft /> Atrás
              </Button>
            )}
            <Button size="sm" variant="primary" onClick={() => (last ? onClose() : setI(i + 1))}>
              {last ? "Listo" : "Siguiente"}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
