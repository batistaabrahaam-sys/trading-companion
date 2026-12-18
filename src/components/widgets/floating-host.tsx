"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { X } from "lucide-react";
import { useNow } from "@/lib/store/hooks";
import { useWidgetSnapshot } from "@/lib/widgets/use-snapshot";
import { useWidgetActions } from "@/lib/widgets/actions";
import { WIDGET_INFO, type StudioWidgetKind } from "@/lib/widgets/config";
import { WidgetView } from "./widget-view";

/**
 * Floating widget: an always-on-top mini window (Document Picture-in-Picture,
 * Chrome/Edge 116+ on desktop). It renders live from this tab, so it only
 * exists while Penguin Companion stays open in the browser or as an app.
 */
type PipWindow = Window & typeof globalThis;
interface DocumentPiP {
  requestWindow: (o: { width: number; height: number }) => Promise<PipWindow>;
  window: PipWindow | null;
}

const usePip = create<{ win: PipWindow | null; mount: HTMLElement | null; kind: StudioWidgetKind | null }>(() => ({
  win: null,
  mount: null,
  kind: null,
}));

export const useFloatingKind = () => usePip((s) => s.kind);

function copyStyles(target: Document) {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const css = Array.from(sheet.cssRules)
        .map((r) => r.cssText)
        .join("\n");
      const el = target.createElement("style");
      el.textContent = css;
      target.head.appendChild(el);
    } catch {
      if (sheet.href) {
        const link = target.createElement("link");
        link.rel = "stylesheet";
        link.href = sheet.href;
        target.head.appendChild(link);
      }
    }
  }
}

export function floatingSupported() {
  return typeof window !== "undefined" && "documentPictureInPicture" in window;
}

export async function openFloating(kind: StudioWidgetKind) {
  const api = (window as Window & { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture;
  if (!api) throw new Error("Tu navegador no permite ventanas flotantes (Chrome o Edge 116+ en escritorio).");
  const cur = usePip.getState();
  if (cur.win && !cur.win.closed) {
    usePip.setState({ kind });
    cur.win.focus();
    return;
  }
  const win = await api.requestWindow({ width: 360, height: 236 });
  const d = win.document;
  copyStyles(d);
  const root = document.documentElement;
  d.documentElement.className = root.className;
  d.documentElement.lang = root.lang;
  for (const k of ["theme", "accent", "reduceMotion"]) {
    const v = root.dataset[k];
    if (v) d.documentElement.dataset[k] = v;
  }
  d.title = "Penguin Companion";
  d.body.className = "app-backdrop min-h-full";
  const mount = d.createElement("div");
  mount.className = "h-dvh p-2";
  d.body.appendChild(mount);
  win.addEventListener("pagehide", () => usePip.setState({ win: null, mount: null, kind: null }));
  usePip.setState({ win, mount, kind });
}

export function closeFloating() {
  usePip.getState().win?.close();
  usePip.setState({ win: null, mount: null, kind: null });
}

function FloatingContent({ kind }: { kind: StudioWidgetKind }) {
  const now = useNow(1000);
  const snap = useWidgetSnapshot(now);
  const actions = useWidgetActions(snap, { onOpen: () => window.focus() });
  return (
    <div className="group relative h-full">
      <WidgetView kind={kind} snap={snap} now={now} actions={actions} className="h-full" />
      <button
        onClick={closeFloating}
        aria-label={`Cerrar ${WIDGET_INFO[kind].name} flotante`}
        className="absolute right-11 top-4 grid size-6 place-items-center rounded-md text-muted opacity-0 transition group-hover:opacity-100 hover:bg-white/5 hover:text-fg [&_svg]:size-3.5"
      >
        <X />
      </button>
    </div>
  );
}

export function FloatingWidgetHost() {
  const { mount, kind, win } = usePip();
  // keep theme/accent of the floating window in sync with the app
  useEffect(() => {
    if (!win) return;
    const root = document.documentElement;
    const sync = () => {
      for (const k of ["theme", "accent", "reduceMotion"]) {
        const v = root.dataset[k];
        if (v) win.document.documentElement.dataset[k] = v;
      }
    };
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true });
    return () => mo.disconnect();
  }, [win]);
  if (!mount || !kind) return null;
  return createPortal(<FloatingContent kind={kind} />, mount);
}
