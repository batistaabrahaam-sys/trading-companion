"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Loader2 } from "lucide-react";
import type { Book as EpubBook, Rendition, Contents } from "epubjs";
import { bookGet, bookSet } from "@/lib/books/idb";
import { cn } from "@/lib/utils";
import { HL_COLOR, THEME_BG, type EngineHandle, type EngineProps } from "./engine";

const THEMES = {
  dark: { body: { background: THEME_BG.dark, color: "#e5e7eb" }, a: { color: "#7cb3ff" }, "::selection": { background: "rgba(96,165,250,.35)" } },
  sepia: { body: { background: THEME_BG.sepia, color: "#3b2f20" }, a: { color: "#7a4b12" } },
  light: { body: { background: THEME_BG.light, color: "#16181d" }, a: { color: "#1d4ed8" } },
};

interface Relocated {
  start: { cfi: string; href: string; index: number; percentage?: number };
}

/**
 * EPUB rendered by epub.js in paginated mode: font size and theme follow the
 * reader preferences; positions are CFIs; highlights are epub.js annotations.
 */
export function EpubView({
  ref,
  blob,
  book,
  prefs,
  initial,
  highlights,
  onLocation,
  onSelection,
  onError,
  onTap,
  onActivity,
}: EngineProps & { ref: Ref<EngineHandle> }) {
  const host = useRef<HTMLDivElement>(null);
  const rendition = useRef<Rendition | null>(null);
  const epub = useRef<EpubBook | null>(null);
  const hrefs = useRef<string[]>([]);
  const shown = useRef(new Set<string>());
  const [ready, setReady] = useState(false);
  const cbs = useRef({ onLocation, onSelection, onTap, onActivity });
  useEffect(() => {
    cbs.current = { onLocation, onSelection, onTap, onActivity };
  });

  useImperativeHandle(
    ref,
    () => ({
      next: () => void rendition.current?.next(),
      prev: () => void rendition.current?.prev(),
      goTo: (t) => {
        const r = rendition.current;
        if (!r) return;
        if (t.cfi) void r.display(t.cfi);
        else if (t.href) void r.display(t.href);
        else if (t.page != null) void r.display(hrefs.current[t.page - 1] ?? undefined);
      },
    }),
    [],
  );

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const ePub = (await import("epubjs")).default;
        const b = ePub(await blob.arrayBuffer());
        epub.current = b;
        await b.ready;
        if (!live || !host.current) return;
        hrefs.current = ((b.spine as unknown as { spineItems: { href: string }[] }).spineItems ?? []).map((s) => s.href);
        const r = b.renderTo(host.current, {
          width: "100%",
          height: "100%",
          flow: "paginated",
          spread: host.current.clientWidth > 900 ? "auto" : "none",
          allowScriptedContent: false,
        } as never);
        rendition.current = r;
        for (const [name, styles] of Object.entries(THEMES)) r.themes.register(name, styles);
        r.themes.select(prefs.theme);
        r.themes.fontSize(`${prefs.fontScale}%`);

        r.on("relocated", (loc: Relocated) => {
          const index = loc.start.index;
          const located = b.locations.length() ? b.locations.percentageFromCfi(loc.start.cfi) : null;
          const navItem = findNav(b, loc.start.href);
          cbs.current.onLocation({ page: index + 1, total: hrefs.current.length, cfi: loc.start.cfi, chapter: navItem, progress: located });
          cbs.current.onSelection(null);
        });
        r.on("selected", (cfiRange: string, contents: Contents) => {
          const range = r.getRange(cfiRange);
          const text = range?.toString().replace(/\s+/g, " ").trim() ?? "";
          if (text.length < 2) return;
          const frame = (contents.window as Window).frameElement?.getBoundingClientRect();
          const rb = range.getBoundingClientRect();
          const x = (frame?.left ?? 0) + rb.left + rb.width / 2;
          const y = (frame?.top ?? 0) + rb.top;
          const loc = r.currentLocation() as unknown as Relocated | undefined;
          cbs.current.onSelection({
            text: text.slice(0, 4000),
            page: (loc?.start?.index ?? 0) + 1,
            cfi: cfiRange,
            rects: [],
            anchor: { x, y, bottom: y + rb.height },
          });
        });
        r.on("click", () => {
          cbs.current.onActivity();
          const sel = (r.getContents() as unknown as Contents[])[0]?.window?.getSelection();
          if (!sel || sel.isCollapsed) cbs.current.onTap();
        });
        r.on("keyup", (e: KeyboardEvent) => {
          if (e.key === "ArrowRight") void r.next();
          if (e.key === "ArrowLeft") void r.prev();
        });
        // swipe inside the book's iframe
        r.hooks.content.register((contents: Contents) => {
          let s: { x: number; y: number; t: number } | null = null;
          const doc = contents.document;
          doc.addEventListener("touchstart", (e) => {
            cbs.current.onActivity();
            s = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now() } : null;
          });
          doc.addEventListener("touchend", (e) => {
            if (!s) return;
            const dx = e.changedTouches[0].clientX - s.x;
            const dy = e.changedTouches[0].clientY - s.y;
            const quick = Date.now() - s.t < 700;
            s = null;
            if (!quick || Math.abs(dx) < 60 || Math.abs(dy) > 50 || !doc.getSelection()?.isCollapsed) return;
            void (dx < 0 ? r.next() : r.prev());
          });
          // a tap elsewhere clears our selection menu
          doc.addEventListener("selectionchange", () => {
            if (doc.getSelection()?.isCollapsed) cbs.current.onSelection(null);
          });
        });

        const start = initial.cfi ?? (initial.page > 1 ? hrefs.current[initial.page - 1] : undefined);
        await r.display(start || undefined);
        if (!live) return;
        setReady(true);

        // positions for exact percentages: cached on the device after the first time
        const saved = await bookGet<string>("locations", book.id).catch(() => undefined);
        if (saved) b.locations.load(saved);
        else {
          await b.locations.generate(1200);
          void bookSet("locations", book.id, b.locations.save()).catch(() => {});
        }
        const cur = r.currentLocation() as unknown as Relocated | undefined;
        if (live && cur?.start) {
          cbs.current.onLocation({
            page: cur.start.index + 1,
            total: hrefs.current.length,
            cfi: cur.start.cfi,
            chapter: findNav(b, cur.start.href),
            progress: b.locations.percentageFromCfi(cur.start.cfi),
          });
        }
      } catch (e) {
        console.error(e);
        if (live) onError("No se pudo abrir el EPUB. El archivo puede estar dañado.");
      }
    })();
    return () => {
      live = false;
      rendition.current?.destroy();
      epub.current?.destroy();
      rendition.current = null;
      epub.current = null;
      shown.current = new Set();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  useEffect(() => {
    const r = rendition.current;
    if (!r || !ready) return;
    r.themes.select(prefs.theme);
    r.themes.fontSize(`${prefs.fontScale}%`);
  }, [prefs.theme, prefs.fontScale, ready]);

  // highlights as epub.js annotations
  useEffect(() => {
    const r = rendition.current;
    if (!r || !ready) return;
    const want = new Map(highlights.filter((h) => h.cfi).map((h) => [h.cfi!, h]));
    for (const cfi of shown.current) {
      if (!want.has(cfi)) {
        r.annotations.remove(cfi, "highlight");
        shown.current.delete(cfi);
      }
    }
    for (const [cfi, h] of want) {
      if (shown.current.has(cfi)) continue;
      r.annotations.add("highlight", cfi, {}, undefined, "tc-hl", {
        fill: HL_COLOR[h.color] ?? HL_COLOR.yellow,
        "fill-opacity": "1",
        "mix-blend-mode": "multiply",
      });
      shown.current.add(cfi);
    }
  }, [highlights, ready]);

  return (
    <div className="relative h-full w-full" style={{ background: THEME_BG[prefs.theme] }} data-testid="epub-view">
      <div ref={host} className="absolute inset-x-2 inset-y-3 sm:inset-x-8" />
      <div className={cn("pointer-events-none absolute inset-0 grid place-items-center transition-opacity", ready ? "opacity-0" : "opacity-100")}>
        <Loader2 className={cn("size-6 animate-spin", prefs.theme === "dark" ? "text-white/50" : "text-black/40")} />
      </div>
    </div>
  );
}

function findNav(b: EpubBook, href: string): string | null {
  const base = href.split("#")[0];
  let hit: string | null = null;
  const walk = (items: { href: string; label: string; subitems?: unknown[] }[]) => {
    for (const it of items) {
      const h = it.href.split("#")[0];
      if (!hit && (h === base || base.endsWith(h) || h.endsWith(base))) hit = it.label.trim();
      if (it.subitems?.length) walk(it.subitems as never);
    }
  };
  walk((b.navigation?.toc ?? []) as never);
  return hit;
}
