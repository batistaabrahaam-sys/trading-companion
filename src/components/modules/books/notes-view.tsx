"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BookOpen, Highlighter, NotebookPen, Pencil, Quote, Search, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { GlassPanel, EmptyState } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useCollection } from "@/lib/store/hooks";
import { norm } from "@/lib/knowledge/text";
import { removeMark, removeNote, updateNote } from "@/lib/books/actions";
import type { Book, BookMark, BookNote, BookNoteKind } from "@/types/domain";
import { NOTE_KIND_LABEL } from "./shared";

type Kind = "all" | BookNoteKind | "highlight";
type Entry = { kind: "note"; at: string; note: BookNote } | { kind: "highlight"; at: string; mark: BookMark };

const fmt = (iso: string) => new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/** All notes and highlighted passages, linked to their book and page. */
export function NotesView({ books }: { books: Book[] }) {
  const notes = useCollection("bookNotes");
  const marks = useCollection("bookMarks");
  const [bookId, setBookId] = useState("all");
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const titles = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const entries = useMemo<Entry[]>(() => {
    const nq = norm(q);
    const list: Entry[] = [
      ...notes.map((n) => ({ kind: "note" as const, at: n.updatedAt, note: n })),
      ...marks.filter((m) => m.kind === "highlight").map((m) => ({ kind: "highlight" as const, at: m.createdAt, mark: m })),
    ];
    return list
      .filter((e) => {
        const bid = e.kind === "note" ? e.note.bookId : e.mark.bookId;
        if (!titles.has(bid)) return false;
        if (bookId !== "all" && bid !== bookId) return false;
        if (kind !== "all" && (e.kind === "note" ? e.note.kind : "highlight") !== kind) return false;
        if (nq) {
          const text = e.kind === "note" ? `${e.note.content} ${e.note.quote ?? ""} ${e.note.chapter ?? ""}` : e.mark.text;
          if (!norm(text).includes(nq)) return false;
        }
        return true;
      })
      .sort((a, b) => b.at.localeCompare(a.at));
  }, [notes, marks, titles, bookId, kind, q]);

  const total = notes.length + marks.filter((m) => m.kind === "highlight").length;
  if (!total) {
    return (
      <GlassPanel>
        <EmptyState
          icon={<NotebookPen />}
          title="Aún no tienes notas"
          description="Mientras lees, selecciona un texto para resaltarlo o guardarlo como nota, idea, concepto o reflexión. Todo queda enlazado a su libro y página."
        />
      </GlassPanel>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en tus notas…" className="pl-9" aria-label="Buscar notas" />
        </div>
        <Select value={bookId} onChange={(e) => setBookId(e.target.value)} className="sm:w-56" aria-label="Libro">
          <option value="all">Todos los libros</option>
          {books.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </Select>
        <Select value={kind} onChange={(e) => setKind(e.target.value as Kind)} className="sm:w-44" aria-label="Tipo">
          <option value="all">Todo</option>
          {(Object.keys(NOTE_KIND_LABEL) as BookNoteKind[]).map((k) => (
            <option key={k} value={k}>
              {NOTE_KIND_LABEL[k]}
            </option>
          ))}
          <option value="highlight">Resaltados</option>
        </Select>
      </div>

      {!entries.length ? (
        <EmptyState compact icon={<Search />} title="Nada coincide con el filtro" />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {entries.map((e) => {
            const bid = e.kind === "note" ? e.note.bookId : e.mark.bookId;
            const book = titles.get(bid)!;
            const page = e.kind === "note" ? e.note.page : e.mark.page;
            const href = `/app/books/${bid}${page ? `?p=${page}` : ""}`;
            const id = e.kind === "note" ? e.note.id : e.mark.id;
            return (
              <li key={id} className="glass flex flex-col gap-2 p-3.5">
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className={cn(
                      "inline-flex h-5 items-center gap-1 rounded-full border px-2 font-medium",
                      e.kind === "highlight" ? "border-orange/25 bg-orange/10 text-orange" : "border-accent/25 bg-accent/10 text-accent",
                    )}
                  >
                    {e.kind === "highlight" ? <Highlighter className="size-3" /> : <NotebookPen className="size-3" />}
                    {e.kind === "highlight" ? "Resaltado" : NOTE_KIND_LABEL[e.note.kind]}
                  </span>
                  <span className="min-w-0 truncate text-muted">
                    {book.title}
                    {page ? ` · ${book.format === "pdf" ? "pág." : "sección"} ${page}` : ""}
                  </span>
                  <span className="ml-auto shrink-0 text-muted/70">{fmt(e.at)}</span>
                </div>
                {e.kind === "note" && e.note.chapter && <p className="truncate text-[11px] text-muted">{e.note.chapter}</p>}
                {(e.kind === "highlight" ? e.mark.text : e.note.quote) && (
                  <p className="flex gap-1.5 text-[12.5px] text-fg/75 italic">
                    <Quote className="mt-0.5 size-3 shrink-0 text-muted" />
                    <span className="line-clamp-5">{e.kind === "highlight" ? e.mark.text : e.note.quote}</span>
                  </p>
                )}
                {e.kind === "note" &&
                  (editing === e.note.id ? (
                    <div className="space-y-2">
                      <Textarea value={draft} onChange={(ev) => setDraft(ev.target.value)} className="min-h-20" autoFocus aria-label="Editar nota" />
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                          Cancelar
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          onClick={() => {
                            updateNote(e.note.id, { content: draft.trim() });
                            setEditing(null);
                          }}
                        >
                          Guardar
                        </Button>
                      </div>
                    </div>
                  ) : (
                    e.note.content && <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-fg/90">{e.note.content}</p>
                  ))}
                <div className="mt-auto flex items-center gap-1 pt-1">
                  <Button asChild size="sm" variant="ghost">
                    <Link href={href}>
                      <BookOpen /> Ir al libro
                    </Link>
                  </Button>
                  {e.kind === "note" && (
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Editar nota"
                      onClick={() => {
                        setEditing(e.note.id);
                        setDraft(e.note.content);
                      }}
                    >
                      <Pencil />
                    </Button>
                  )}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label="Eliminar"
                    className="ml-auto hover:text-danger"
                    onClick={() => (e.kind === "note" ? removeNote(e.note.id) : removeMark(e.mark.id))}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
