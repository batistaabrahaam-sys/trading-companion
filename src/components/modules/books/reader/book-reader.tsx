"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Bookmark,
  Download,
  BookmarkCheck,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Expand,
  FileWarning,
  Highlighter,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Moon,
  NotebookPen,
  RefreshCw,
  Sparkles,
  Sun,
  SunMedium,
  Type,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState, PageSkeleton } from "@/components/ui/panel";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { addBookmark, addHighlight, markOpened, removeMark, savePosition, setStatus, type Position } from "@/lib/books/actions";
import { downloadOriginal, relinkFile } from "@/lib/books/files";
import type { Book, BookMark, BookNote, BookReaderPrefs } from "@/types/domain";
import { ProgressBar, pct } from "../shared";
import type { EngineHandle, Selection, Target } from "./engine";
import { PdfView } from "./pdf-view";
import { EpubView } from "./epub-view";
import { useBookFile, useBookText, useReadingTimer } from "./hooks";
import { AiPanel, type AiRequest } from "./ai-panel";
import { MarksPanel, NotesPanel, TocPanel, type NoteDraft } from "./side-panels";

type Panel = "toc" | "marks" | "notes" | "ai";
const PANEL_TITLE: Record<Panel, string> = { toc: "Índice", marks: "Marcadores", notes: "Notas", ai: "Asistente de IA" };
const THEME_NEXT: Record<BookReaderPrefs["theme"], BookReaderPrefs["theme"]> = { dark: "sepia", sepia: "light", light: "dark" };
const THEME_LABEL: Record<BookReaderPrefs["theme"], string> = { dark: "Oscuro", sepia: "Sepia", light: "Claro" };
const EMPTY_MARKS: BookMark[] = [];
const EMPTY_NOTES: BookNote[] = [];

export function BookReader({ id, initialPage, initialPanel }: { id: string; initialPage: number | null; initialPanel: Panel | null }) {
  const hydrated = useHydrated();
  const router = useRouter();
  const book = useAppStore((s) => {
    const b = s.books[id];
    return b && !b.deletedAt ? b : null;
  });
  const prefs = useAppStore((s) => s.settings.bookReader);
  const setSettings = useAppStore((s) => s.setSettings);
  const allMarks = useAppStore((s) => s.bookMarks);
  const allNotes = useAppStore((s) => s.bookNotes);
  const marks = useMemo(() => {
    const l = Object.values(allMarks).filter((m) => m.bookId === id && !m.deletedAt);
    return l.length ? l : EMPTY_MARKS;
  }, [allMarks, id]);
  const notes = useMemo(() => {
    const l = Object.values(allNotes).filter((n) => n.bookId === id && !n.deletedAt);
    return l.length ? l : EMPTY_NOTES;
  }, [allNotes, id]);
  const highlights = useMemo(() => marks.filter((m) => m.kind === "highlight"), [marks]);

  const { state: file, reload } = useBookFile(book);
  const blob = file.kind === "ready" ? file.blob : null;
  const { index, status: textStatus } = useBookText(book, blob);
  const engine = useRef<EngineHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<Position | null>(null);
  const [panel, setPanel] = useState<Panel | null>(initialPanel);
  const [focus, setFocus] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [aiRequest, setAiRequest] = useState<AiRequest | null>(null);
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const opened = useRef(false);
  const [initial, setInitial] = useState<{ page: number; cfi: string | null } | null>(null);

  const bump = useReadingTimer(book ? id : null, file.kind === "ready" && !engineError);

  useEffect(() => {
    if (!book || opened.current) return;
    opened.current = true;
    setInitial(initialPage ? { page: initialPage, cfi: null } : { page: book.lastPage || 1, cfi: book.lastLocation });
    markOpened(book.id);
  }, [book, initialPage]);

  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  const onLocation = useCallback(
    (p: Position) => {
      setPos(p);
      savePosition(id, p);
      bump();
    },
    [id, bump],
  );
  const onSelection = useCallback((s: Selection | null) => setSelection(s), []);
  const onTap = useCallback(() => setChrome((c) => !c), []);
  const goTo = useCallback((t: Target) => {
    engine.current?.goTo(t);
    if (window.matchMedia("(max-width: 1023px)").matches) setPanel(null);
  }, []);

  // keyboard: arrows / page keys turn pages (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        engine.current?.next();
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        engine.current?.prev();
      } else if (e.key === "Escape") {
        if (prefsOpen) setPrefsOpen(false);
        else if (selection) setSelection(null);
        else if (panel) setPanel(null);
        else if (focus) setFocus(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection, panel, focus, prefsOpen]);

  if (!hydrated) return <PageSkeleton />;
  if (!book) {
    return (
      <EmptyState
        icon={<BookOpen />}
        title="Libro no encontrado"
        description="Puede que se haya eliminado o que todavía no se haya sincronizado en este dispositivo."
        action={
          <Button asChild variant="primary">
            <Link href="/app/books">Volver a la biblioteca</Link>
          </Button>
        }
      />
    );
  }

  const setPrefs = (p: Partial<BookReaderPrefs>) => setSettings({ bookReader: { ...prefs, ...p } });
  const isPdf = book.format === "pdf";
  const page = pos?.page ?? initial?.page ?? 1;
  const total = pos?.total ?? book.pageCount;
  const progress = book.status === "finished" ? 1 : (pos?.progress ?? (total ? page / total : 0));
  const bookmark = marks.find((m) => m.kind === "bookmark" && m.page === page);
  const chapter = pos?.chapter ?? null;
  const showChrome = !focus || chrome;
  const unit = isPdf ? "Pág" : "Sección";

  const toggleBookmark = () => {
    if (bookmark) {
      removeMark(bookmark.id);
      toast("Marcador quitado");
    } else {
      addBookmark(book.id, page, chapter ?? `${unit}. ${page}`, isPdf ? null : (pos?.cfi ?? null));
      toast.success(`Marcador en ${unit.toLowerCase()}. ${page}`);
    }
  };
  const step = (dir: 1 | -1) =>
    isPdf
      ? setPrefs({ zoom: Math.round(Math.min(4, Math.max(0.6, prefs.zoom + dir * 0.15)) * 100) / 100 })
      : setPrefs({ fontScale: Math.min(180, Math.max(80, prefs.fontScale + dir * 10)) });
  const togglePanel = (p: Panel) => setPanel((cur) => (cur === p ? null : p));
  const clearSel = () => {
    window.getSelection()?.removeAllRanges();
    setSelection(null);
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen().catch(() => toast.error("Tu navegador no permite pantalla completa aquí."));
  };

  const iconBtn = "size-9 shrink-0 rounded-xl";

  return (
    <div
      ref={root}
      className={cn(
        "flex flex-col overflow-hidden bg-bg",
        focus || fullscreen
          ? "fixed inset-0 z-[60]"
          : "fixed inset-0 z-[55] lg:relative lg:inset-auto lg:z-auto lg:h-[calc(100dvh-4.5rem-var(--music-h,0px))] lg:rounded-3xl lg:border lg:border-white/8",
      )}
      data-testid="book-reader"
    >
      {/* top bar */}
      <header
        className={cn(
          "glass-strong z-20 flex shrink-0 items-center gap-1 border-b border-white/8 px-2 pt-[max(0.4rem,env(safe-area-inset-top))] pb-1.5 transition-[margin,opacity] duration-300 sm:gap-1.5 sm:px-3",
          !showChrome && "pointer-events-none -mb-14 opacity-0",
        )}
      >
        <Button
          variant="ghost"
          size="icon"
          className={iconBtn}
          aria-label="Cerrar lector"
          onClick={() => (focus ? setFocus(false) : router.push("/app/books"))}
        >
          {focus ? <X /> : <ArrowLeft />}
        </Button>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate text-[13px] font-semibold text-fg">{book.title}</p>
          <p className="truncate text-[11px] text-muted">{chapter ?? book.author ?? ""}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className={cn(iconBtn, panel === "toc" && "bg-white/[0.08] text-fg")}
          aria-label="Índice"
          aria-pressed={panel === "toc"}
          onClick={() => togglePanel("toc")}
        >
          <List />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn(iconBtn, bookmark && "text-accent")}
          aria-label={bookmark ? "Quitar marcador" : "Añadir marcador"}
          aria-pressed={!!bookmark}
          onClick={toggleBookmark}
        >
          {bookmark ? <BookmarkCheck /> : <Bookmark />}
        </Button>
        <div className="relative">
          <Button
            variant="ghost"
            size="icon"
            className={cn(iconBtn, prefsOpen && "bg-white/[0.08] text-fg")}
            aria-label="Ajustes de lectura"
            aria-expanded={prefsOpen}
            onClick={() => setPrefsOpen((v) => !v)}
          >
            <Type />
          </Button>
          {prefsOpen && (
            <>
              <button type="button" aria-label="Cerrar ajustes" className="fixed inset-0 z-30 cursor-default" onClick={() => setPrefsOpen(false)} />
              <div className="glass glass-strong absolute top-11 right-0 z-40 w-64 space-y-3 p-3" role="dialog" aria-label="Ajustes de lectura">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-muted">{isPdf ? "Zoom" : "Tamaño de letra"}</span>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="glass" onClick={() => step(-1)} aria-label={isPdf ? "Reducir zoom" : "Reducir letra"}>
                      A−
                    </Button>
                    <span className="w-11 text-center text-[12px] tabular-nums">{isPdf ? pct(prefs.zoom) : `${prefs.fontScale}%`}</span>
                    <Button size="sm" variant="glass" onClick={() => step(1)} aria-label={isPdf ? "Aumentar zoom" : "Aumentar letra"}>
                      A+
                    </Button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-muted">Tema</span>
                  <div className="flex gap-1">
                    {(["dark", "sepia", "light"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setPrefs({ theme: t })}
                        aria-pressed={prefs.theme === t}
                        className={cn(
                          "h-8 rounded-lg border px-2.5 text-[11.5px]",
                          prefs.theme === t ? "border-accent/50 text-accent" : "border-white/10 text-muted hover:text-fg",
                        )}
                      >
                        {isPdf && t === "light" ? "Original" : THEME_LABEL[t]}
                      </button>
                    ))}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="glass"
                  className="w-full"
                  onClick={() => {
                    setFocus(true);
                    setChrome(false);
                    setPrefsOpen(false);
                    setPanel(null);
                  }}
                >
                  <Maximize2 /> Modo sin distracciones
                </Button>
                <Button
                  size="sm"
                  variant="glass"
                  className="w-full"
                  onClick={() => {
                    setPrefsOpen(false);
                    void downloadOriginal(book).then((ok) => ok || toast.error("El archivo no está disponible en este dispositivo."));
                  }}
                >
                  <Download /> Descargar archivo original
                </Button>
              </div>
            </>
          )}
        </div>
        <Button
          variant="ghost"
          size="icon"
          className={cn(iconBtn, "hidden sm:inline-flex")}
          aria-label={`Tema: ${THEME_LABEL[prefs.theme]}`}
          onClick={() => setPrefs({ theme: THEME_NEXT[prefs.theme] })}
        >
          {prefs.theme === "dark" ? <Moon /> : prefs.theme === "sepia" ? <SunMedium /> : <Sun />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn(iconBtn, "hidden sm:inline-flex")}
          aria-label={focus ? "Salir del modo sin distracciones" : "Modo sin distracciones"}
          onClick={() => {
            setFocus((f) => !f);
            setChrome(true);
          }}
        >
          {focus ? <Minimize2 /> : <Maximize2 />}
        </Button>
        {typeof document !== "undefined" && document.fullscreenEnabled && (
          <Button
            variant="ghost"
            size="icon"
            className={cn(iconBtn, "hidden md:inline-flex")}
            aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
            onClick={toggleFullscreen}
          >
            <Expand />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className={cn(iconBtn, panel === "notes" && "bg-white/[0.08] text-fg")}
          aria-label="Notas y marcadores"
          aria-pressed={panel === "notes" || panel === "marks"}
          onClick={() => togglePanel("notes")}
        >
          <NotebookPen />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={cn(iconBtn, panel === "ai" ? "bg-violet/20 text-violet" : "text-violet")}
          aria-label="Asistente de IA"
          aria-pressed={panel === "ai"}
          onClick={() => togglePanel("ai")}
        >
          <Sparkles />
        </Button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          {file.kind === "loading" && (
            <div className="grid h-full place-items-center text-muted" role="status">
              <span className="flex items-center gap-2 text-sm">
                <Loader2 className="size-4 animate-spin" /> Abriendo el libro…
              </span>
            </div>
          )}
          {(file.kind === "missing" || file.kind === "error") && <MissingFile book={book} kind={file.kind} onLinked={reload} />}
          {engineError && (
            <div className="absolute inset-0 z-10 grid place-items-center bg-bg/90 p-6">
              <EmptyState
                icon={<FileWarning />}
                title={engineError}
                action={
                  <Button onClick={() => (setEngineError(null), reload())}>
                    <RefreshCw /> Reintentar
                  </Button>
                }
              />
            </div>
          )}
          {blob &&
            initial &&
            (isPdf ? (
              <PdfView
                ref={engine}
                blob={blob}
                book={book}
                prefs={prefs}
                initial={initial}
                highlights={highlights}
                onLocation={onLocation}
                onSelection={onSelection}
                onError={setEngineError}
                onTap={onTap}
                onActivity={bump}
              />
            ) : (
              <EpubView
                ref={engine}
                blob={blob}
                book={book}
                prefs={prefs}
                initial={initial}
                highlights={highlights}
                onLocation={onLocation}
                onSelection={onSelection}
                onError={setEngineError}
                onTap={onTap}
                onActivity={bump}
              />
            ))}
          {blob && (
            <>
              <button
                type="button"
                aria-label="Página anterior"
                onClick={() => engine.current?.prev()}
                className="absolute top-1/2 left-1 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-black/30 text-snow/70 backdrop-blur transition hover:bg-black/50 hover:text-snow lg:grid"
              >
                <ChevronLeft className="size-5" />
              </button>
              <button
                type="button"
                aria-label="Página siguiente"
                onClick={() => engine.current?.next()}
                className="absolute top-1/2 right-1 z-10 hidden size-10 -translate-y-1/2 place-items-center rounded-full bg-black/30 text-snow/70 backdrop-blur transition hover:bg-black/50 hover:text-snow lg:grid"
              >
                <ChevronRight className="size-5" />
              </button>
            </>
          )}
        </div>

        {panel && (
          <>
            <button
              type="button"
              aria-label="Cerrar panel"
              className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-[2px] lg:hidden"
              onClick={() => setPanel(null)}
            />
            <aside
              className="glass-strong fixed inset-x-0 bottom-0 z-[71] flex h-[80dvh] flex-col overflow-hidden rounded-t-3xl border-t border-white/10 pb-[env(safe-area-inset-bottom)] lg:static lg:z-auto lg:h-auto lg:w-[360px] lg:shrink-0 lg:rounded-none lg:border-t-0 lg:border-l lg:pb-0 xl:w-[400px]"
              aria-label={PANEL_TITLE[panel]}
            >
              <div className="flex shrink-0 items-center gap-1 border-b border-white/8 px-2 py-1.5">
                {(panel === "notes" || panel === "marks" ? (["notes", "marks"] as const) : ([panel] as const)).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPanel(p)}
                    className={cn("h-8 rounded-lg px-2.5 text-[13px] font-medium", panel === p ? "bg-white/[0.08] text-fg" : "text-muted hover:text-fg")}
                  >
                    {PANEL_TITLE[p]}
                    {p === "notes" && notes.length > 0 && <span className="ml-1 text-[11px] text-muted">{notes.length}</span>}
                    {p === "marks" && marks.length > 0 && <span className="ml-1 text-[11px] text-muted">{marks.length}</span>}
                  </button>
                ))}
                <Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Cerrar panel" onClick={() => setPanel(null)}>
                  <X />
                </Button>
              </div>
              <div className={cn("min-h-0 flex-1", panel === "ai" ? "flex flex-col" : "scrollbar-thin overflow-y-auto")}>
                {panel === "toc" && <TocPanel book={book} page={page} chapter={chapter} onGoTo={goTo} />}
                {panel === "marks" && <MarksPanel book={book} marks={marks} onGoTo={goTo} />}
                {panel === "notes" && <NotesPanel book={book} notes={notes} page={page} chapter={chapter} draft={noteDraft} onGoTo={goTo} />}
                {panel === "ai" && (
                  <AiPanel book={book} index={index} textStatus={textStatus} page={page} request={aiRequest} onGoTo={(p) => goTo({ page: p })} />
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* bottom bar */}
      <footer
        className={cn(
          "glass-strong z-20 shrink-0 space-y-1.5 border-t border-white/8 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] transition-[margin,opacity] duration-300",
          !showChrome && "pointer-events-none -mt-16 opacity-0",
        )}
      >
        {page >= total && total > 1 && book.status !== "finished" && (
          <div className="flex items-center justify-center gap-2 text-[12px] text-muted">
            ¿Terminaste el libro?
            <Button size="sm" variant="outline" className="h-7" onClick={() => (setStatus(book, "finished"), toast.success("¡Libro terminado! 🎉"))}>
              Marcar como terminado
            </Button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => engine.current?.prev()} disabled={!blob} aria-label="Anterior">
            <ChevronLeft /> <span className="hidden sm:inline">Anterior</span>
          </Button>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-muted tabular-nums">
              <span>
                {unit} {page} / {total}
              </span>
              <span className="font-semibold text-fg">{pct(progress)}</span>
            </div>
            <ProgressBar value={progress} />
          </div>
          <Button variant="ghost" size="sm" onClick={() => engine.current?.next()} disabled={!blob} aria-label="Siguiente">
            <span className="hidden sm:inline">Siguiente</span> <ChevronRight />
          </Button>
        </div>
      </footer>

      {selection && (
        <SelectionMenu
          sel={selection}
          onHighlight={() => {
            addHighlight(book.id, selection.page, selection.text, selection.rects, selection.cfi);
            toast.success("Texto resaltado");
            clearSel();
          }}
          onNote={() => {
            setNoteDraft({ quote: selection.text, page: selection.page, cfi: selection.cfi, nonce: Date.now() });
            setPanel("notes");
            clearSel();
          }}
          onExplain={() => {
            setAiRequest({ mode: "explain", selection: { text: selection.text, page: selection.page }, send: true, nonce: Date.now() });
            setPanel("ai");
            clearSel();
          }}
          onAsk={() => {
            setAiRequest({ mode: "ask", selection: { text: selection.text, page: selection.page }, send: false, nonce: Date.now() });
            setPanel("ai");
            clearSel();
          }}
          onCopy={() => {
            void navigator.clipboard?.writeText(selection.text).then(() => toast.success("Copiado"));
            clearSel();
          }}
        />
      )}
    </div>
  );
}

function SelectionMenu({
  sel,
  onHighlight,
  onNote,
  onExplain,
  onAsk,
  onCopy,
}: {
  sel: Selection;
  onHighlight: () => void;
  onNote: () => void;
  onExplain: () => void;
  onAsk: () => void;
  onCopy: () => void;
}) {
  const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const W = 300;
  const left = Math.min(Math.max(8, sel.anchor.x - W / 2), (typeof window !== "undefined" ? window.innerWidth : 400) - W - 8);
  // on touch screens the system menu sits above the selection: go below it
  const top = coarse || sel.anchor.y < 70 ? sel.anchor.bottom + 10 : sel.anchor.y - 52;
  const btn = "flex h-9 flex-1 flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[10px] text-fg/85 hover:bg-white/[0.08] [&_svg]:size-4";
  return (
    <div
      role="toolbar"
      aria-label="Acciones sobre el texto seleccionado"
      className="glass glass-strong fixed z-[80] flex gap-0.5 !rounded-xl p-1 shadow-2xl"
      style={{ left, top: Math.min(top, (typeof window !== "undefined" ? window.innerHeight : 800) - 60), width: W }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <button type="button" className={btn} onClick={onHighlight}>
        <Highlighter className="text-orange" /> Resaltar
      </button>
      <button type="button" className={btn} onClick={onNote}>
        <NotebookPen className="text-accent" /> Nota
      </button>
      <button type="button" className={btn} onClick={onExplain}>
        <Sparkles className="text-violet" /> Explicar
      </button>
      <button type="button" className={btn} onClick={onAsk}>
        <Sparkles className="text-violet" /> Preguntar
      </button>
      <button type="button" className={btn} onClick={onCopy}>
        <Copy /> Copiar
      </button>
    </div>
  );
}

function MissingFile({ book, kind, onLinked }: { book: Book; kind: "missing" | "error"; onLinked: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid h-full place-items-center p-6">
      <div className="max-w-sm text-center">
        <EmptyState
          icon={<FileWarning />}
          title={kind === "error" ? "No se pudo descargar el archivo de tu cuenta" : "El archivo no está en este dispositivo"}
          description={
            kind === "error"
              ? "Revisa tu conexión e inténtalo de nuevo."
              : book.storagePath
                ? "Inicia sesión con tu cuenta para descargarlo, o selecciona el mismo archivo desde este dispositivo."
                : `Se importó en otro dispositivo sin copia en la cuenta. Selecciona el mismo archivo (${book.fileName}) para leerlo aquí.`
          }
        />
        <input
          ref={input}
          type="file"
          accept={book.format === "pdf" ? ".pdf,application/pdf" : ".epub,application/epub+zip"}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setBusy(true);
            relinkFile(book, f)
              .then(() => (toast.success("Archivo vinculado"), onLinked()))
              .catch((err: Error) => toast.error(err.message))
              .finally(() => setBusy(false));
          }}
        />
        <div className="flex justify-center gap-2">
          {kind === "error" && (
            <Button onClick={onLinked}>
              <RefreshCw /> Reintentar
            </Button>
          )}
          <Button variant="primary" onClick={() => input.current?.click()} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Seleccionar archivo
          </Button>
        </div>
      </div>
    </div>
  );
}
