"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Loader2 } from "lucide-react";
import { openPdf, pdfjs, type PdfDoc } from "@/lib/books/pdf";
import { chapterAt } from "@/lib/books/text";
import { cn } from "@/lib/utils";
import { HL_COLOR, THEME_BG, type EngineHandle, type EngineProps } from "./engine";

const FILTER = { dark: "invert(0.9) hue-rotate(180deg) brightness(0.96) contrast(0.95)", sepia: "sepia(0.35) saturate(1.1) brightness(0.98)", light: "none" };

/**
 * One PDF page at a time, fitted to the width (zoom on top), rendered by pdf.js
 * on a HiDPI canvas with its text layer, so text can be selected, highlighted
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
  const canvasEl = useRef<HTMLCanvasElement>(null);
  const textEl = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [page, setPage] = useState(Math.min(Math.max(1, initial.page), Math.max(1, book.pageCount)));
  const [width, setWidth] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [renderedKey, setRenderedKey] = useState("");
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
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const canvas = canvasEl.current!;
        canvas.width = Math.floor(viewport.width * dpr);
        canvas.height = Math.floor(viewport.height * dpr);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;
        setSize({ w: Math.floor(viewport.width), h: Math.floor(viewport.height) });
        const ctx = canvas.getContext("2d")!;
        const rt = p.render({ canvas, canvasContext: ctx, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
        task = rt;
        await rt.promise;
        if (cancelled) return;
        const tl = textEl.current!;
        tl.replaceChildren();
        pageEl.current!.style.setProperty("--scale-factor", String(viewport.scale));
        pageEl.current!.style.setProperty("--total-scale-factor", String(viewport.scale));
        const layer = new lib.TextLayer({ textContentSource: p.streamTextContent(), container: tl, viewport });
        textLayer = layer;
        await layer.render();
        const end = document.createElement("div");
        end.className = "endOfContent";
        tl.append(end);
        if (!cancelled) setRenderedKey(key);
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
  }, [doc, page, width, prefs.zoom]);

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
        <div ref={pageEl} className="tc-pdf-page relative shrink-0 shadow-2xl shadow-black/40" style={{ width: size?.w, height: size?.h }} data-page={page}>
          <canvas ref={canvasEl} className="block" style={{ filter: FILTER[prefs.theme] }} />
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
        <Loader2 className={cn("size-6 animate-spin", prefs.theme === "dark" ? "text-white/50" : "text-black/40")} />
      </div>
    </div>
  );
}
