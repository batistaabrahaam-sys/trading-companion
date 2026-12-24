"use client";

import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { dayKey } from "@/lib/time";
import type { Book, BookMark, BookNote, BookStatus } from "@/types/domain";
import { deleteFiles, getText, saveLocalFile, saveText, uploadFile } from "./files";
import type { ImportDraft } from "./import";

const store = () => useAppStore.getState();
const nowISO = () => new Date().toISOString();

/** Fields of the import form the user can edit before saving. */
export type DraftFields = Pick<ImportDraft, "title" | "author" | "category" | "description" | "coverDataUrl">;

export function findByHash(hash: string): Book | undefined {
  return Object.values(store().books).find((b) => !b.deletedAt && b.fileHash === hash);
}

/** Saves an analyzed file as a new book: row (synced), file + text (device), file copy in the account. */
export async function addBook(draft: ImportDraft, fields: DraftFields): Promise<Book> {
  const id = crypto.randomUUID();
  await saveLocalFile(id, draft.file, draft.file.name, draft.hash);
  await saveText(id, draft.text);
  const book = store().create("books", {
    id,
    title: fields.title.trim() || draft.title,
    author: fields.author.trim(),
    category: fields.category,
    description: fields.description.trim(),
    format: draft.format,
    fileName: draft.file.name,
    fileSize: draft.file.size,
    fileHash: draft.hash,
    pageCount: draft.pageCount,
    coverDataUrl: fields.coverDataUrl,
    status: "pending",
    favorite: false,
    progress: 0,
    lastPage: 1,
    lastLocation: null,
    lastChapter: null,
    furthestPage: 0,
    lastOpenedAt: null,
    readingSeconds: 0,
    finishedAt: null,
    storagePath: null,
    hasText: draft.hasText,
    toc: draft.toc,
  });
  void uploadFile(book, draft.file).then((path) => path && store().update("books", id, { storagePath: path }));
  return book;
}

/** Retries the account copy of books imported while signed out (or when the upload failed). */
export async function syncBookFiles(books: Book[], getBlob: (b: Book) => Promise<Blob | null>) {
  for (const b of books) {
    if (b.storagePath || b.deletedAt) continue;
    const blob = await getBlob(b);
    if (!blob) continue;
    const path = await uploadFile(b, blob);
    if (path) store().update("books", b.id, { storagePath: path });
  }
}

export const updateBook = (id: string, patch: Partial<Book>) => store().update("books", id, patch);

export function toggleFavorite(book: Book) {
  updateBook(book.id, { favorite: !book.favorite });
}

export function setStatus(book: Book, status: BookStatus) {
  updateBook(book.id, {
    status,
    finishedAt: status === "finished" ? (book.finishedAt ?? nowISO()) : null,
    progress: status === "finished" ? 1 : book.progress,
  });
}

/** Removes the book, its bookmarks and notes, and its files (device + account). */
export async function deleteBook(book: Book) {
  const s = store();
  s.remove("books", book.id);
  for (const m of Object.values(s.bookMarks)) if (m.bookId === book.id && !m.deletedAt) s.remove("bookMarks", m.id);
  for (const n of Object.values(s.bookNotes)) if (n.bookId === book.id && !n.deletedAt) s.remove("bookNotes", n.id);
  await deleteFiles(book).catch(() => toast.error("No se pudo borrar la copia del archivo en tu cuenta."));
}

export interface Position {
  page: number;
  total: number;
  cfi?: string | null;
  chapter?: string | null;
  /** 0..1 when the engine knows it exactly (EPUB locations); else page / total */
  progress?: number | null;
}

/** Saves where the user is. Called on every page change (user-paced, cheap). */
export function savePosition(bookId: string, pos: Position) {
  const b = store().books[bookId];
  if (!b) return;
  const progress = Math.min(1, Math.max(0, pos.progress ?? (pos.total ? pos.page / pos.total : 0)));
  const patch: Partial<Book> = {
    lastPage: pos.page,
    lastLocation: pos.cfi ?? b.lastLocation,
    lastChapter: pos.chapter ?? null,
    furthestPage: Math.max(b.furthestPage, pos.page),
    progress: b.status === "finished" ? 1 : Math.max(progress, 0),
  };
  if (b.status === "pending") patch.status = "reading";
  const changed = (Object.keys(patch) as (keyof Book)[]).some((k) => b[k] !== patch[k]);
  // new pages feed the mascot; a long jump is someone looking for a place, not reading
  const fresh = pos.page - b.furthestPage;
  if (b.format === "pdf" && fresh > 0 && fresh <= 5) store().addPages(dayKey(new Date(), store().settings.timezone), fresh);
  if (changed) updateBook(bookId, patch);
}

export function markOpened(bookId: string) {
  const b = store().books[bookId];
  if (b) updateBook(bookId, { lastOpenedAt: nowISO(), status: b.status === "pending" ? "reading" : b.status });
}

export function addReadingTime(bookId: string, seconds: number) {
  const b = store().books[bookId];
  if (!b || seconds <= 0) return;
  const day = dayKey(new Date(), store().settings.timezone);
  const log = { ...(b.readingLog ?? {}) };
  log[day] = Math.round((log[day] ?? 0) + seconds);
  updateBook(bookId, { readingSeconds: Math.round(b.readingSeconds + seconds), readingLog: log });
}

/* ------------------------------ marks & notes ----------------------------- */

export function addBookmark(bookId: string, page: number, text: string, cfi: string | null = null): BookMark {
  return store().create("bookMarks", { bookId, kind: "bookmark", page, cfi, text: text.slice(0, 200), color: "blue", rects: [] });
}

export function addHighlight(bookId: string, page: number, text: string, rects: BookMark["rects"], cfi: string | null, color = "yellow"): BookMark {
  return store().create("bookMarks", { bookId, kind: "highlight", page, cfi, text: text.slice(0, 4000), color, rects });
}

export const removeMark = (id: string) => store().remove("bookMarks", id);

export function addNote(note: Omit<BookNote, "id" | "createdAt" | "updatedAt" | "deletedAt">): BookNote {
  return store().create("bookNotes", { ...note, content: note.content.slice(0, 20_000), quote: note.quote?.slice(0, 4000) ?? null });
}
export const updateNote = (id: string, patch: Partial<BookNote>) => store().update("bookNotes", id, patch);
export const removeNote = (id: string) => store().remove("bookNotes", id);

export { getText };
