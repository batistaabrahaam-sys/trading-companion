"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BookMarked, BookOpen, Bot, Clock4, Heart, Library, NotebookPen, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { GlassPanel, PanelHeader, EmptyState, PageSkeleton } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useCollection, useHydrated, useShowTrading } from "@/lib/store/hooks";
import { norm } from "@/lib/knowledge/text";
import { CATEGORIES, CATEGORY_LABEL, fmtDuration } from "@/lib/books/text";
import { deleteBook, syncBookFiles, updateBook, type DraftFields } from "@/lib/books/actions";
import { getFile } from "@/lib/books/files";
import { useKnowledgeStatus } from "@/components/modules/knowledge/hooks";
import type { Book, BookCategory, BookStatus } from "@/types/domain";
import { BookCard } from "./book-card";
import { BookFields } from "./book-fields";
import { ImportDialog } from "./import-dialog";
import { NotesView } from "./notes-view";
import { StatsView } from "./stats-view";
import { NOTE_KIND_LABEL, pct } from "./shared";

type Tab = "library" | "notes" | "stats";
type StatusFilter = "all" | BookStatus;

const byRecent = (a: Book, b: Book) => (b.lastOpenedAt ?? b.createdAt).localeCompare(a.lastOpenedAt ?? a.createdAt);

export function BookLibrary() {
  const trading = useShowTrading();
  const hydrated = useHydrated();
  const books = useCollection("books");
  const notes = useCollection("bookNotes");
  const ai = useKnowledgeStatus();
  const [tab, setTab] = useState<Tab>("library");
  const [cat, setCat] = useState<"all" | BookCategory>("all");
  const [status, setStatusFilter] = useState<StatusFilter>("all");
  const [q, setQ] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState<Book | null>(null);
  const synced = useRef(false);

  // books imported while signed out get their account copy as soon as possible
  useEffect(() => {
    if (!hydrated || synced.current || !books.length) return;
    synced.current = true;
    void syncBookFiles(
      books.filter((b) => !b.storagePath),
      async (b) => {
        const r = await getFile(b);
        return r.ok ? r.blob : null;
      },
    ).catch(() => {});
  }, [hydrated, books]);

  const sorted = useMemo(() => [...books].sort(byRecent), [books]);
  const filtered = useMemo(() => {
    const nq = norm(q);
    return sorted.filter(
      (b) =>
        (cat === "all" || b.category === cat) &&
        (status === "all" || b.status === status) &&
        (!nq || norm(`${b.title} ${b.author} ${b.description}`).includes(nq)),
    );
  }, [sorted, cat, status, q]);
  const filtering = cat !== "all" || status !== "all" || !!q.trim();
  const recent = sorted.filter((b) => b.lastOpenedAt && b.status !== "finished").slice(0, 4);
  const favorites = sorted.filter((b) => b.favorite);

  const finished = books.filter((b) => b.status === "finished").length;
  const reading = books.filter((b) => b.status === "reading").length;
  const pending = books.length - finished - reading;
  const totalProgress = books.length ? books.reduce((a, b) => a + b.progress, 0) / books.length : 0;
  const seconds = books.reduce((a, b) => a + b.readingSeconds, 0);
  const lastRead = sorted.find((b) => b.lastOpenedAt) ?? sorted[0];
  const recentNotes = [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 4);
  const titleOf = (id: string) => books.find((b) => b.id === id)?.title ?? "Libro eliminado";

  if (!hydrated) return <PageSkeleton />;

  const grid = (list: Book[]) => (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {list.map((b, i) => (
        <BookCard key={b.id} book={b} index={i} onEdit={() => setEditing(b)} onDelete={() => setDeleting(b)} />
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl border border-accent/30 bg-accent/12 text-accent shadow-[0_0_30px_-6px_rgb(var(--accent)/0.7)]">
            <BookOpen className="size-6" />
          </span>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">Book Companion</h1>
            <p className="text-sm text-muted">{trading ? "Lee, aprende y profundiza en los conceptos del trading" : "Lee, aprende y guarda tus notas"}</p>
          </div>
        </div>
        <Button variant="primary" onClick={() => setImportOpen(true)} className="self-start sm:self-auto">
          <Plus /> Agregar Libro
        </Button>
      </header>

      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <GlassPanel className="flex items-center gap-3 p-3 sm:p-4">
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-emerald/12 text-emerald sm:grid">
            <BookMarked className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted">Libros leídos</p>
            <p className="font-display text-xl font-semibold tabular-nums sm:text-2xl">
              {finished}
              <span className="text-sm font-normal text-muted"> / {books.length}</span>
            </p>
          </div>
        </GlassPanel>
        <GlassPanel className="flex items-center gap-3 p-3 sm:p-4">
          <div className="hidden sm:block">
            <ProgressRing value={totalProgress} size={44} stroke={5}>
              <span className="text-[10px] font-semibold tabular-nums">{pct(totalProgress)}</span>
            </ProgressRing>
          </div>
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted">Progreso total</p>
            <p className="font-display text-xl font-semibold tabular-nums sm:text-2xl">{pct(totalProgress)}</p>
          </div>
        </GlassPanel>
        <GlassPanel className="flex items-center gap-3 p-3 sm:p-4">
          <span className="hidden size-10 shrink-0 place-items-center rounded-xl bg-violet/12 text-violet sm:grid">
            <Clock4 className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-[11px] text-muted" title="Tiempo activo con el lector abierto en esta app">
              Tiempo de lectura
            </p>
            <p className="font-display text-xl font-semibold tabular-nums sm:text-2xl">{fmtDuration(seconds)}</p>
          </div>
        </GlassPanel>
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "library", label: <span className="whitespace-nowrap">Mi biblioteca</span> },
          { value: "notes", label: <span className="whitespace-nowrap">Mis notas</span> },
          { value: "stats", label: "Estadísticas" },
        ]}
        className="w-full sm:w-auto"
      />

      {tab === "notes" && <NotesView books={books} />}
      {tab === "stats" && <StatsView books={books} />}

      {tab === "library" && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <div className="min-w-0 space-y-5">
            <div className="space-y-3">
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por título, autor…" className="pl-9" aria-label="Buscar libros" />
                </div>
                <Select
                  value={status}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="w-36 shrink-0"
                  aria-label="Estado de lectura"
                >
                  <option value="all">Todos</option>
                  <option value="reading">Leyendo</option>
                  <option value="pending">Pendientes</option>
                  <option value="finished">Terminados</option>
                </Select>
              </div>
              <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Categorías">
                {(["all", ...CATEGORIES] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="tab"
                    aria-selected={cat === c}
                    onClick={() => setCat(c)}
                    className={cn(
                      "h-8 shrink-0 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors",
                      cat === c ? "border-accent/40 bg-accent/15 text-accent" : "border-white/8 bg-white/[0.03] text-muted hover:text-fg",
                    )}
                  >
                    {c === "all" ? "Todos" : CATEGORY_LABEL[c]}
                  </button>
                ))}
              </div>
            </div>

            {!books.length ? (
              <GlassPanel>
                <EmptyState
                  icon={<Library />}
                  title="Tu biblioteca está vacía"
                  description="Agrega tus libros en PDF o EPUB. Se guardan en tu dispositivo y en tu cuenta, con tu progreso, marcadores y notas."
                  action={
                    <Button variant="primary" onClick={() => setImportOpen(true)}>
                      <Plus /> Agregar libro
                    </Button>
                  }
                />
              </GlassPanel>
            ) : filtering ? (
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-fg/90">
                  Resultados <span className="font-normal text-muted">({filtered.length})</span>
                </h2>
                {filtered.length ? (
                  grid(filtered)
                ) : (
                  <EmptyState compact icon={<Search />} title="Ningún libro coincide" description="Prueba con otra búsqueda o categoría." />
                )}
              </section>
            ) : (
              <>
                {recent.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-fg/90">
                      <BookOpen className="size-4 text-accent" /> Continuar leyendo
                    </h2>
                    {grid(recent)}
                  </section>
                )}
                {favorites.length > 0 && (
                  <section className="space-y-3">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-fg/90">
                      <Heart className="size-4 text-danger" /> Favoritos
                    </h2>
                    {grid(favorites)}
                  </section>
                )}
                <section className="space-y-3">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-fg/90">
                    <Library className="size-4 text-muted" /> Mis libros <span className="font-normal text-muted">({books.length})</span>
                  </h2>
                  {grid(sorted)}
                </section>
              </>
            )}
          </div>

          <aside className="min-w-0 space-y-4">
            <GlassPanel>
              <PanelHeader title="Tu progreso de lectura" icon={<BookMarked />} />
              <div className="flex items-center gap-4">
                <ProgressRing value={books.length ? finished / books.length : 0} size={96} stroke={8}>
                  <div className="text-center">
                    <p className="font-display text-lg leading-none font-semibold tabular-nums">{books.length ? pct(finished / books.length) : "0%"}</p>
                    <p className="mt-0.5 text-[10px] text-muted">leídos</p>
                  </div>
                </ProgressRing>
                <ul className="space-y-1.5 text-[12.5px]">
                  <li className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-emerald" /> Leídos <b className="ml-auto pl-3 tabular-nums">{finished}</b>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-accent" /> En progreso <b className="ml-auto pl-3 tabular-nums">{reading}</b>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="size-2 rounded-full bg-white/30" /> Pendientes <b className="ml-auto pl-3 tabular-nums">{pending}</b>
                  </li>
                </ul>
              </div>
            </GlassPanel>

            <GlassPanel>
              <PanelHeader
                title="Notas recientes"
                icon={<NotebookPen />}
                action={
                  notes.length > 0 && (
                    <Button size="sm" variant="ghost" onClick={() => setTab("notes")}>
                      Ver todas
                    </Button>
                  )
                }
              />
              {recentNotes.length ? (
                <ul className="space-y-2">
                  {recentNotes.map((n) => (
                    <li key={n.id}>
                      <Link
                        href={`/app/books/${n.bookId}${n.page ? `?p=${n.page}` : ""}`}
                        className="glass-inset block rounded-xl p-2.5 transition hover:border-accent/30"
                      >
                        <p className="line-clamp-2 text-[12.5px] text-fg/90">{n.content || n.quote}</p>
                        <p className="mt-1 truncate text-[10.5px] text-muted">
                          {NOTE_KIND_LABEL[n.kind]} · {titleOf(n.bookId)}
                          {n.page ? ` · pág. ${n.page}` : ""}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState
                  compact
                  icon={<NotebookPen />}
                  title="Sin notas todavía"
                  description="Selecciona un texto al leer para guardar una nota o un resaltado."
                />
              )}
            </GlassPanel>

            <GlassPanel className="relative overflow-hidden">
              <div className="pointer-events-none absolute -top-10 -right-10 size-36 rounded-full bg-violet/20 blur-3xl" />
              <PanelHeader title="Asistente de IA" icon={<Bot />} subtitle="Explica, resume y aplica lo que lees" />
              <p className="mb-3 text-[12.5px] leading-relaxed text-muted">
                Responde con el contenido real del libro y cita la página. Separa lo que dice el autor de su propia explicación.
              </p>
              {ai && !ai.ai && <p className="mb-3 text-[11.5px] text-orange">La IA aún no está configurada en el servidor (falta ANTHROPIC_API_KEY).</p>}
              <Button asChild={!!lastRead} variant="primary" className="w-full" disabled={!lastRead}>
                {lastRead ? (
                  <Link href={`/app/books/${lastRead.id}?panel=ai`}>
                    <Sparkles /> Preguntar
                  </Link>
                ) : (
                  <span>
                    <Sparkles /> Preguntar
                  </span>
                )}
              </Button>
            </GlassPanel>
          </aside>
        </div>
      )}

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <EditDialog book={editing} onClose={() => setEditing(null)} />
      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)}>
        {deleting && (
          <DialogContent title="Eliminar libro" description={deleting.title}>
            <p className="text-sm text-muted">
              Se borrarán el libro, su archivo (en este dispositivo y en tu cuenta), su progreso, marcadores y notas. No se puede deshacer.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDeleting(null)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  const b = deleting;
                  setDeleting(null);
                  void deleteBook(b).then(() => toast.success("Libro eliminado"));
                }}
              >
                <Trash2 /> Eliminar
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function EditDialog({ book, onClose }: { book: Book | null; onClose: () => void }) {
  return (
    <Dialog open={!!book} onOpenChange={(v) => !v && onClose()}>
      {book && <EditForm key={book.id} book={book} onClose={onClose} />}
    </Dialog>
  );
}

function EditForm({ book, onClose }: { book: Book; onClose: () => void }) {
  const [fields, setFields] = useState<DraftFields>({
    title: book.title,
    author: book.author,
    category: book.category,
    description: book.description,
    coverDataUrl: book.coverDataUrl,
  });
  return (
    <DialogContent title="Editar libro" description={book.fileName} className="max-w-xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!fields.title.trim()) return toast.error("El título no puede estar vacío.");
          updateBook(book.id, { ...fields, title: fields.title.trim(), author: fields.author.trim(), description: fields.description.trim() });
          toast.success("Cambios guardados");
          onClose();
        }}
        className="space-y-4"
      >
        <BookFields idPrefix={`edit-${book.id}`} value={fields} onChange={setFields} originalCover={book.coverDataUrl} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary">
            Guardar
          </Button>
        </div>
      </form>
    </DialogContent>
  );
}
