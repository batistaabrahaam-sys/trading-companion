"use client";

import { getSupabase } from "@/lib/supabase/client";
import type { Book } from "@/types/domain";
import { bookDel, bookGet, bookSet, type BookText, type StoredFile } from "./idb";
import { sha256 } from "./import";

/**
 * Where a book's file lives: this device (IndexedDB) first; with a Supabase
 * account also the private bucket `books` (folder = user id, enforced by the
 * Storage policies in migration 0004), so the other devices can download it.
 */

export const BUCKET = "books";
/** Supabase bucket limit (set in 0004); bigger files stay on this device only. */
export const CLOUD_MAX_BYTES = 50 * 1024 * 1024;

async function cloud() {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  return data.user ? { sb, userId: data.user.id } : null;
}

const ext = (b: Pick<Book, "format">) => (b.format === "pdf" ? "pdf" : "epub");
export const mimeOf = (b: Pick<Book, "format">) => (b.format === "pdf" ? "application/pdf" : "application/epub+zip");

export async function saveLocalFile(bookId: string, file: Blob, name: string, hash: string) {
  const stored: StoredFile = { blob: file, name, type: file.type, hash };
  await bookSet("files", bookId, stored);
}

export const saveText = (bookId: string, text: BookText) => bookSet("texts", bookId, text);
export const getText = (bookId: string) => bookGet<BookText>("texts", bookId).catch(() => undefined);

/** Uploads the file to the user's folder. Returns the storage path, or null (no account / too big / no bucket). */
export async function uploadFile(book: Pick<Book, "id" | "format" | "fileSize">, file: Blob): Promise<string | null> {
  if (book.fileSize > CLOUD_MAX_BYTES) return null;
  const c = await cloud().catch(() => null);
  if (!c) return null;
  const path = `${c.userId}/${book.id}.${ext(book)}`;
  const { error } = await c.sb.storage.from(BUCKET).upload(path, file, { upsert: true, contentType: mimeOf(book) });
  if (error) {
    console.warn("book upload failed", error.message);
    return null;
  }
  return path;
}

export type FileResult = { ok: true; blob: Blob } | { ok: false; reason: "missing" | "download" };

/** The book's file: from this device, else downloaded from the account (and cached here). */
export async function getFile(book: Book): Promise<FileResult> {
  const local = await bookGet<StoredFile>("files", book.id).catch(() => undefined);
  if (local?.blob) return { ok: true, blob: local.blob };
  if (!book.storagePath) return { ok: false, reason: "missing" };
  const c = await cloud().catch(() => null);
  if (!c) return { ok: false, reason: "missing" };
  const { data, error } = await c.sb.storage.from(BUCKET).download(book.storagePath);
  if (error || !data) return { ok: false, reason: "download" };
  await saveLocalFile(book.id, data, book.fileName, book.fileHash).catch(() => {});
  return { ok: true, blob: data };
}

/** Hands the user the file exactly as it was imported. Returns false when it is not available. */
export async function downloadOriginal(book: Book): Promise<boolean> {
  const f = await getFile(book);
  if (!f.ok) return false;
  const file = new File([f.blob], book.fileName || `${book.title}.${ext(book)}`, { type: mimeOf(book) });
  // an installed iPhone app ignores the download attribute: its share sheet has "Guardar en Archivos"
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (apple && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if ((e as Error).name === "AbortError") return true;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export async function hasLocalFile(bookId: string): Promise<boolean> {
  return !!(await bookGet<StoredFile>("files", bookId).catch(() => undefined));
}

/** Re-links a file picked on this device to an existing book (must be the same file). */
export async function relinkFile(book: Book, file: File): Promise<void> {
  const hash = await sha256(await file.arrayBuffer());
  if (hash !== book.fileHash) throw new Error("Ese archivo no es el mismo que importaste para este libro.");
  await saveLocalFile(book.id, file, file.name, hash);
}

export async function deleteFiles(book: Book) {
  await Promise.allSettled([bookDel("files", book.id), bookDel("texts", book.id), bookDel("locations", book.id)]);
  if (!book.storagePath) return;
  const c = await cloud().catch(() => null);
  if (c) await c.sb.storage.from(BUCKET).remove([book.storagePath]);
}
