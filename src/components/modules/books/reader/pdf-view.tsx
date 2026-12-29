"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Loader2 } from "lucide-react";
import { openPdf, pdfjs, type PdfDoc } from "@/lib/books/pdf";
import { chapterAt } from "@/lib/books/text";
import { cn } from "@/lib/utils";
import { HL_COLOR, THEME_BG, type EngineHandle, type EngineProps } from "./engine";

const FILTER = { dark: "invert(0.93) hue-rotate(180deg)", sepia: "sepia(0.35) saturate(1.1) brightness(0.98)", light: "none" };

/** iOS cannot draw a canvas with more pixels than this. */
const MAX_PIXELS = 16_000_000;

/**
 * Canvas pixels per CSS pixel. Never fewer than the screen has, or the text looks blurry; ordinary monitors get
 * twice theirs, and a page enlarged with two fingers gets more.
 */
function density(cssW: number, cssH: number, pinch: number) {
  const dpr = window.devicePixelRatio || 1;
  const want = (dpr < 2 ? dpr * 2 : dpr) * pinch;
  return Math.min(want, Math.sqrt(MAX_PIXELS / (cssW * cssH)));
}

/**
 * One PDF page at a time, fitted to the width (zoom on top), rendered by pdf.js
 * on a canvas as sharp as the screen with its text layer, so text can be selected, highlighted
 * and sent to the assistant.
 */
export function PdfView({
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
  const scroller = useRef<HTMLDivElement>(null);
  const pageEl = useRef<HTMLDivElement>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const textKey = useRef("");
  const textEl = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(Math.min(Math.max(1, initial.page), Math.max(1, book.pageCount)));
  const [width, setWidth] = useState(0);
  const [renderedKey, setRenderedKey] = useState("");
  /** screen pixel ratio (changes with the browser zoom or the monitor) and two-finger zoom, in whole steps */
  const [display, setDisplay] = useState({ dpr: 1, pinch: 1 });
  const total = doc?.numPages ?? book.pageCount;

  // open the document once
  useEffect(() => {
    let live = true;
    let opened: PdfDoc | null = null;
    void (async () => {
      try {
        opened = await openPdf(await blob.arrayBuffer());
        if (live) setDoc(opened);
        else void opened.destroy();
      } catch {
        if (live) onError("No se pudo abrir el PDF. El archivo puede estar dañado.");
      }
    })();
    return () => {
      live = false;
      void opened?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blob]);

  // available width
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // draw again when the screen's pixels or the two-finger zoom change, once the gesture ends
  useEffect(() => {
    const vv = window.visualViewport;
    let t: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const next = { dpr: window.devicePixelRatio || 1, pinch: Math.min(4, Math.max(1, Math.ceil((vv?.scale ?? 1) - 0.05))) };
      setDisplay((s) => (s.dpr === next.dpr && s.pinch === next.pinch ? s : next));
    };
    const later = () => {
      clearTimeout(t);
      t = setTimeout(read, 250);
    };
    read();
    window.addEventListener("resize", later);
    vv?.addEventListener("resize", later);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", later);
      vv?.removeEventListener("resize", later);
    };
  }, []);

  const go = useCallback((n: number) => setPage((p) => Math.min(Math.max(1, Math.round(n)), total || p)), [total]);
  useImperativeHandle(ref, () => ({ next: () => go(page + 1), prev: () => go(page - 1), goTo: (t) => t.page != null && go(t.page) }), [go, page]);

  // report position
  useEffect(() => {
    if (!doc) return;
    onLocation({ page, total: doc.numPages, chapter: chapterAt(book.toc, page)?.title ?? null });
    onSelection(null);
    scroller.current?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, page]);

  // render the page (canvas + text layer)
  useEffect(() => {
    if (!doc || !width) return;
    let cancelled = false;
    let task: { cancel: () => void } | null = null;
    let textLayer: { cancel: () => void } | null = null;
    const key = `${page}:${width}:${prefs.zoom}`;
    void (async () => {
      try {
        const lib = await pdfjs();
        const p = await doc.getPage(page);
        if (cancelled) return;
        const base = p.getViewport({ scale: 1 });
        const fit = Math.min(width - 16, 900) / base.width;
        const viewport = p.getViewport({ scale: Math.max(0.2, fit * prefs.zoom) });
        // a size in whole screen pixels, so the browser never has to stretch the page
        const dpr = window.devicePixelRatio || 1;
        const w = Math.round(viewport.width * dpr) / dpr;
        const h = Math.round(viewport.height * dpr) / dpr;
        const k = density(w, h, display.pinch);
        // drawn apart and swapped in when ready: the previous page stays until then
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(w * k);
        canvas.height = Math.round(h * k);
        canvas.style.cssText = `display:block;width:${w}px;height:${h}px`;
        const ctx = canvas.getContext("2d", { alpha: false })!;
        const rt = p.render({ canvas, canvasContext: ctx, viewport, transform: [canvas.width / viewport.width, 0, 0, canvas.height / viewport.height, 0, 0] });
        task = rt;
        await rt.promise;
        if (cancelled) {
          canvas.width = 0;
          return;
        }
        const host = canvasHost.current!;
        const old = host.querySelector("canvas");
        host.replaceChildren(canvas);
        if (old) old.width = 0; // iOS frees the memory at once
        const el = pageEl.current!;
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        // centering can leave the page between two screen pixels
        el.style.left = "0px";
        const x = el.getBoundingClientRect().left;
        if (display.pinch === 1) el.style.left = `${Math.round(x * dpr) / dpr - x}px`;
        // only the sharpness changed: keep the text layer, and with it the selection
        if (textKey.current === key) return;
        textKey.current = "";
        const tl = textEl.current!;
        tl.replaceChildren();
        el.style.setProperty("--scale-factor", String(viewport.scale));
        el.style.setProperty("--total-scale-factor", String(viewport.scale));
        const layer = new lib.TextLayer({ textContentSource: p.streamTextContent(), container: tl, viewport });
        textLayer = layer;
        await layer.render();
        const end = document.createElement("div");
        end.className = "endOfContent";
        tl.append(end);
        if (!cancelled) {
          textKey.current = key;
          setRenderedKey(key);
        }
        // warm up the next page
        if (page < doc.numPages) void doc.getPage(page + 1).catch(() => {});
      } catch (e) {
        if (!cancelled && (e as { name?: string })?.name !== "RenderingCancelledException") {
          setRenderedKey(key);
          onError("No se pudo mostrar esta página.");
        }
      }
    })();
    return () => {
      cancelled = true;
      task?.cancel();
      textLayer?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, page, width, prefs.zoom, display]);

  // selection inside the text layer
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const read = () => {
      const sel = window.getSelection();
      const tl = textEl.current;
      const pg = pageEl.current;
      if (!sel || sel.isCollapsed || !tl || !pg || !sel.rangeCount) return onSelection(null);
      const range = sel.getRangeAt(0);
      if (!tl.contains(range.commonAncestorContainer)) return;
      const text = sel.toString().replace(/\s+/g, " ").trim();
      if (text.length < 2) return onSelection(null);
      const box = pg.getBoundingClientRect();
      const rects = [...range.getClientRects()]
        .filter((r) => r.width > 1 && r.height > 1)
        .map((r) => ({ x: (r.left - box.left) / box.width, y: (r.top - box.top) / box.height, w: r.width / box.width, h: r.height / box.height }))
        .filter((r) => r.x > -0.05 && r.y > -0.05 && r.x < 1.05 && r.y < 1.05);
      const b = range.getBoundingClientRect();
      onSelection({ text: text.slice(0, 4000), page, cfi: null, rects, anchor: { x: b.left + b.width / 2, y: b.top, bottom: b.bottom } });
    };
    const onChange = () => {
      clearTimeout(t);
      t = setTimeout(read, 220);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      clearTimeout(t);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [page, onSelection]);

  // swipe between pages (touch, when the page fits the width)
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    onActivity();
    const p = e.touches[0];
    touch.current = e.touches.length === 1 ? { x: p.clientX, y: p.clientY, t: Date.now() } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s || prefs.zoom > 1.05) return;
    const p = e.changedTouches[0];
    const dx = p.clientX - s.x;
    const dy = p.clientY - s.y;
    if (Date.now() - s.t > 700 || Math.abs(dx) < 60 || Math.abs(dy) > 50) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    go(dx < 0 ? page + 1 : page - 1);
  };
  const onClick = (e: React.MouseEvent) => {
    onActivity();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) return;
    const box = scroller.current!.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    if (x > 0.3 && x < 0.7) onTap();
  };

  const rendering = renderedKey !== `${page}:${width}:${prefs.zoom}`;
  const marks = highlights.filter((h) => h.page === page && h.rects.length);

  return (
    <div
      ref={scroller}
      className="scrollbar-thin relative h-full w-full overflow-auto"
      style={{ background: THEME_BG[prefs.theme] }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onClick={onClick}
      onScroll={onActivity}
      data-testid="pdf-view"
    >
      <div className="flex min-h-full min-w-fit justify-center px-2 py-3">
        <div ref={pageEl} className="tc-pdf-page relative shrink-0 shadow-2xl shadow-black/40" data-page={page}>
          <div ref={canvasHost} style={{ filter: FILTER[prefs.theme] }} />
          <div className="pointer-events-none absolute inset-0 z-[1]">
            {marks.flatMap((m) =>
              m.rects.map((r, i) => (
                <span
                  key={`${m.id}-${i}`}
                  className="absolute rounded-[2px] mix-blend-multiply"
                  style={{
                    left: `${r.x * 100}%`,
                    top: `${r.y * 100}%`,
                    width: `${r.w * 100}%`,
                    height: `${r.h * 100}%`,
                    background: HL_COLOR[m.color] ?? HL_COLOR.yellow,
                    mixBlendMode: prefs.theme === "dark" ? "screen" : "multiply",
                  }}
                />
              )),
            )}
          </div>
          <div ref={textEl} className="textLayer" />
        </div>
      </div>
      <div
        className={cn("pointer-events-none absolute inset-0 grid place-items-center transition-opacity", rendering ? "opacity-100" : "opacity-0")}
        aria-hidden={!rendering}
      >
        <Loader2 className={cn("size-6 animate-spin", prefs.theme === "dark" ? "text-snow/50" : "text-black/40")} />
      </div>
    </div>
  );
}
