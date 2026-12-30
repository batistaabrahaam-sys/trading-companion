"use client";

import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { downscaleImage } from "@/lib/image-tools";
import { uid } from "@/lib/store";

/**
 * Pictures of the boards. They live on this device (IndexedDB) and, with an account, also in the private
 * bucket `station` (one folder per user, migration 0023) so the other devices can show them.
 */
const DB = "tc-station";
const STORE = "images";
const BUCKET = "station";
const MAX_SIDE = 1600;

interface Stored {
  blob: Blob;
  /** user id of the account that has a copy */
  up?: string;
}

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbp = null;
      reject(req.error);
    };
  });
  return dbp;
}
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
const read = (id: string) => run<Stored | undefined>("readonly", (s) => s.get(id));
const write = (id: string, v: Stored) => run<IDBValidKey>("readwrite", (s) => s.put(v, id));

async function cloud() {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session ? { files: sb.storage.from(BUCKET), user: data.session.user.id } : null;
}

async function upload(id: string): Promise<void> {
  const [c, rec] = await Promise.all([cloud(), read(id)]);
  if (!c || !rec || rec.up === c.user) return;
  const { error } = await c.files.upload(`${c.user}/${id}`, rec.blob, { upsert: true, contentType: rec.blob.type });
  if (!error) await write(id, { ...rec, up: c.user });
}

/** Uploads the pictures of these boards that the account does not have yet. */
export async function uploadPending(ids: string[]) {
  for (const id of new Set(ids)) await upload(id).catch(() => {});
}

/** Shrinks and stores a picture. Null when the file is not a picture the browser can open. */
export async function addImage(file: Blob): Promise<{ id: string; width: number; height: number } | null> {
  const img = await downscaleImage(file, MAX_SIDE, { webp: 0.84, jpeg: 0.86 }).catch(() => null);
  if (!img) return null;
  const id = uid();
  await write(id, { blob: img.blob });
  urls.set(id, URL.createObjectURL(img.blob));
  void upload(id).catch(() => {});
  return { id, width: img.width, height: img.height };
}

const urls = new Map<string, string>();
const loading = new Map<string, Promise<string | null>>();

async function load(id: string): Promise<string | null> {
  let blob = (await read(id).catch(() => undefined))?.blob;
  if (!blob) {
    const c = await cloud();
    const got = await c?.files.download(`${c.user}/${id}`);
    if (!c || !got?.data) return null;
    blob = got.data;
    await write(id, { blob, up: c.user }).catch(() => {});
  }
  const url = URL.createObjectURL(blob);
  urls.set(id, url);
  return url;
}

/** Address of a picture: undefined while it loads, null when this device cannot get it. */
export function useStationImage(id: string): string | null | undefined {
  const [url, setUrl] = useState<string | null | undefined>(() => urls.get(id));
  useEffect(() => {
    let alive = true;
    const job = urls.has(id) ? Promise.resolve(urls.get(id)!) : (loading.get(id) ?? load(id).catch(() => null));
    loading.set(id, job);
    void job.then((u) => {
      loading.delete(id);
      if (alive) setUrl(u);
    });
    return () => {
      alive = false;
    };
  }, [id]);
  return url;
}
