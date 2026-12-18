"use client";

import { useState } from "react";
import { Bookmark, Highlighter, List, NotebookPen, Plus, Quote, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/panel";
import { addNote, removeMark, removeNote } from "@/lib/books/actions";
import { chapterAt } from "@/lib/books/text";
import type { Book, BookMark, BookNote, BookNoteKind } from "@/types/domain";
import { NOTE_KIND_LABEL } from "../shared";
import type { Target } from "./engine";

export function TocPanel({ book, page, chapter, onGoTo }: { book: Book; page: number; chapter: string | null; onGoTo: (t: Target) => void }) {
  const [jump, setJump] = useState("");
  const current = book.format === "pdf" ? chapterAt(book.toc, page)?.title : chapter;
  return (
    <div className="space-y-3 p-3">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = Number.parseInt(jump, 10);
          if (Number.isFinite(n)) onGoTo({ page: Math.min(Math.max(1, n), book.pageCount) });
          setJump("");
        }}
      >
        <label className="text-[12px] text-muted" htmlFor="toc-jump">
          Ir a {book.format === "pdf" ? "página" : "sección"}
        </label>
        <input
          id="toc-jump"
          inputMode="numeric"
          value={jump}
          onChange={(e) => setJump(e.target.value.replace(/\D/g, ""))}
          placeholder={`1–${book.pageCount}`}
          className="glass-inset h-8 w-20 rounded-lg px-2 text-[13px] outline-none focus:border-accent/50"
        />
        <Button type="submit" size="sm" variant="glass" disabled={!jump}>
          Ir
        </Button>
      </form>
      {book.toc.length ? (
        <ol className="space-y-0.5">
          {book.toc.map((t, i) => {
            const active = current && t.title === current;
            return (
              <li key={`${t.title}-${i}`}>
                <button
                  type="button"
                  onClick={() => onGoTo(t.href && book.format === "epub" ? { href: t.href } : { page: t.page ?? 1 })}
                  className={cn(
                    "flex w-full items-baseline gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-white/[0.05]",
                    active ? "bg-accent/12 text-accent" : "text-fg/85",
                  )}
                  style={{ paddingLeft: `${0.625 + t.level * 0.9}rem` }}
                >
                  <span className="min-w-0 flex-1">{t.title}</span>
                  {t.page != null && book.format === "pdf" && <span className="shrink-0 text-[11px] text-muted tabular-nums">{t.page}</span>}
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState
          compact
          icon={<List />}
          title="Este libro no tiene índice"
          description="No se encontró un índice en el archivo ni títulos de capítulo. Usa “Ir a página”."
        />
      )}
    </div>
  );
}

export function MarksPanel({ book, marks, onGoTo }: { book: Book; marks: BookMark[]; onGoTo: (t: Target) => void }) {
  const list = [...marks].sort((a, b) => a.page - b.page);
  if (!list.length) {
    return (
      <EmptyState
        compact
        icon={<Bookmark />}
        title="Sin marcadores ni resaltados"
        description="Usa el marcador de la barra superior o selecciona un texto para resaltarlo."
        className="p-3"
      />
    );
  }
  return (
    <ul className="space-y-2 p-3">
      {list.map((m) => (
        <li key={m.id} className="glass-inset flex items-start gap-2 rounded-xl p-2.5">
          <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onGoTo(m.cfi ? { cfi: m.cfi } : { page: m.page })}>
            <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
              {m.kind === "bookmark" ? <Bookmark className="size-3 text-accent" /> : <Highlighter className="size-3 text-orange" />}
              {m.kind === "bookmark" ? "Marcador" : "Resaltado"} · {book.format === "pdf" ? "pág." : "sección"} {m.page}
            </p>
            {m.text && <p className={cn("mt-1 line-clamp-3 text-[12.5px] text-fg/85", m.kind === "highlight" && "italic")}>{m.text}</p>}
          </button>
          <Button size="icon-sm" variant="ghost" aria-label="Eliminar" onClick={() => removeMark(m.id)} className="hover:text-danger">
            <Trash2 />
          </Button>
        </li>
      ))}
    </ul>
  );
}

export interface NoteDraft {
  quote: string | null;
  page: number;
  cfi: string | null;
  nonce: number;
}

export function NotesPanel({
  book,
  notes,
  page,
  chapter,
  draft,
  onGoTo,
}: {
  book: Book;
  notes: BookNote[];
  page: number;
  chapter: string | null;
  draft: NoteDraft | null;
  onGoTo: (t: Target) => void;
}) {
  return <NotesPanelInner key={draft?.nonce ?? 0} book={book} notes={notes} page={page} chapter={chapter} draft={draft} onGoTo={onGoTo} />;
}

function NotesPanelInner({
  book,
  notes,
  page,
  chapter,
  draft,
  onGoTo,
}: {
  book: Book;
  notes: BookNote[];
  page: number;
  chapter: string | null;
  draft: NoteDraft | null;
  onGoTo: (t: Target) => void;
}) {
  const [open, setOpen] = useState(!!draft);
  const [kind, setKind] = useState<BookNoteKind>(draft?.quote ? "quote" : "note");
  const [content, setContent] = useState("");
  const [quote, setQuote] = useState<string | null>(draft?.quote ?? null);
  const at = draft?.page ?? page;
  const list = [...notes].sort((a, b) => (a.page ?? 0) - (b.page ?? 0) || a.createdAt.localeCompare(b.createdAt));
  const save = () => {
    if (!content.trim() && !quote) return;
    addNote({
      bookId: book.id,
      page: at,
      chapter: (book.format === "pdf" ? chapterAt(book.toc, at)?.title : chapter) ?? null,
      cfi: draft?.cfi ?? null,
      kind,
      content: content.trim(),
      quote,
    });
    setContent("");
    setQuote(null);
    setOpen(false);
  };
  return (
    <div className="space-y-3 p-3">
      {open ? (
        <div className="glass-inset space-y-2 rounded-xl p-2.5">
          <div className="flex items-center gap-2">
            <Select value={kind} onChange={(e) => setKind(e.target.value as BookNoteKind)} className="h-8 text-[12.5px]" aria-label="Tipo de nota">
              {(Object.keys(NOTE_KIND_LABEL) as BookNoteKind[]).map((k) => (
                <option key={k} value={k}>
                  {NOTE_KIND_LABEL[k]}
                </option>
              ))}
            </Select>
            <span className="shrink-0 text-[11px] text-muted">
              {book.format === "pdf" ? "Pág." : "Sección"} {at}
            </span>
          </div>
          {quote && (
            <div className="flex items-start gap-1.5 text-[12px] text-fg/75 italic">
              <Quote className="mt-0.5 size-3 shrink-0 text-muted" />
              <p className="line-clamp-4 flex-1">{quote}</p>
              <button type="button" aria-label="Quitar fragmento" onClick={() => setQuote(null)} className="text-muted not-italic hover:text-fg">
                <X className="size-3.5" />
              </button>
            </div>
          )}
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tu nota, idea o reflexión…"
            className="min-h-20 text-[13px]"
            autoFocus
            aria-label="Contenido de la nota"
          />
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button size="sm" variant="primary" onClick={save} disabled={!content.trim() && !quote}>
              Guardar nota
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" size="sm" className="w-full" onClick={() => setOpen(true)}>
          <Plus /> Nueva nota en {book.format === "pdf" ? "pág." : "sección"} {page}
        </Button>
      )}
      {list.length ? (
        <ul className="space-y-2">
          {list.map((n) => (
            <li key={n.id} className="glass-inset rounded-xl p-2.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left text-[11px] font-medium text-muted"
                  onClick={() => onGoTo(n.cfi ? { cfi: n.cfi } : { page: n.page ?? 1 })}
                >
                  {NOTE_KIND_LABEL[n.kind]}
                  {n.page ? ` · ${book.format === "pdf" ? "pág." : "sección"} ${n.page}` : ""}
                  {n.chapter ? ` · ${n.chapter}` : ""}
                </button>
                <Button size="icon-sm" variant="ghost" aria-label="Eliminar nota" onClick={() => removeNote(n.id)} className="hover:text-danger">
                  <Trash2 />
                </Button>
              </div>
              {n.quote && <p className="mt-1 line-clamp-3 border-l-2 border-white/15 pl-2 text-[12px] text-fg/70 italic">{n.quote}</p>}
              {n.content && <p className="mt-1 text-[12.5px] whitespace-pre-wrap text-fg/90">{n.content}</p>}
            </li>
          ))}
        </ul>
      ) : (
        !open && <EmptyState compact icon={<NotebookPen />} title="Sin notas en este libro" />
      )}
    </div>
  );
}
