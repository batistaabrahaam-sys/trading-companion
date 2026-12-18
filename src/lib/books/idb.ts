"use client";

/**
 * Device storage for Book Companion (IndexedDB, no dependency): the imported
 * files, the text extracted from them and EPUB position maps. Too large for
 * localStorage; the synced book rows only point at them.
 */
const DB = "tc-books";
const VERSION = 1;
export type BookStore = "files" | "texts" | "locations";

export interface StoredFile {
  blob: Blob;
  name: string;
  type: string;
  hash: string;
}

/** Extracted text: one entry per PDF page or EPUB section (1-based order). */
export interface BookText {
  version: 1;
  pages: string[];
  /** EPUB: href of each section */
  hrefs?: string[];
}

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ["files", "texts", "locations"]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbp = null;
      reject(req.error);
    };
  });
  return dbp;
}

function run<T>(store: BookStore, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req.result as T);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

export const bookGet = <T>(store: BookStore, key: string) => run<T | undefined>(store, "readonly", (s) => s.get(key));
export const bookSet = (store: BookStore, key: string, value: unknown) => run<IDBValidKey>(store, "readwrite", (s) => s.put(value, key));
export const bookDel = (store: BookStore, key: string) => run<undefined>(store, "readwrite", (s) => s.delete(key));
export const bookKeys = (store: BookStore) => run<IDBValidKey[]>(store, "readonly", (s) => s.getAllKeys());
