"use client";

import { useSyncExternalStore } from "react";
import { getSupabase } from "@/lib/supabase/client";

/**
 * The user's own wallpaper photo.
 *
 * It is stored on this device only (IndexedDB "tc-wallpapers"), never uploaded
 * automatically. A tiny blurred preview (LQIP, ~1 KB) lives in localStorage so
 * the pre-paint script can show it before the full image loads. Uploading to the
 * private Supabase bucket "wallpapers" (migration 0006) happens only when the
 * user turns on "Guardar en mi cuenta".
 */

const DB = "tc-wallpapers";
const STORE = "photos";
const KEY = "current";
export const LQIP_KEY = "tc-wp-lqip";
/** Photos saved before IndexedDB storage (data URL in localStorage); migrated on first read. */
const LEGACY_KEY = "tc-bg-photo";
export const BUCKET = "wallpapers";
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_INPUT_BYTES = 30 * 1024 * 1024;
const MAX_SIDE = 2560;

interface StoredPhoto {
  blob: Blob;
  width: number;
  height: number;
  updatedAt: string;
}

/* ------------------------------ IndexedDB ------------------------------- */

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE))
        req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbp = null;
      reject(req.error);
    };
  });
  return dbp;
}

function run<T>(
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest,
): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result as T);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      }),
  );
}

/* --------------------------- external store ---------------------------- */

export interface UserWallpaper {
  /** object URL of the full image, or the LQIP while it loads; null = no photo */
  url: string | null;
  /** the full image is loaded (or there is none) */
  ready: boolean;
  width?: number;
  height?: number;
}

let state: UserWallpaper = { url: null, ready: false };
const listeners = new Set<() => void>();
let started = false;
let objectUrl: string | null = null;

function emit(next: UserWallpaper) {
  state = next;
  for (const l of listeners) l();
}

function readLqip(): string | null {
  try {
    return localStorage.getItem(LQIP_KEY) || localStorage.getItem(LEGACY_KEY);
  } catch {
    return null;
  }
}

function setObjectUrl(blob: Blob | null) {
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  objectUrl = blob ? URL.createObjectURL(blob) : null;
  return objectUrl;
}

async function migrateLegacy() {
  let legacy: string | null = null;
  try {
    legacy = localStorage.getItem(LEGACY_KEY);
  } catch {
    return;
  }
  if (!legacy) return;
  try {
    const blob = await (await fetch(legacy)).blob();
    const img = await decode(blob);
    await run("readwrite", (s) =>
      s.put(
        {
          blob,
          width: img.width,
          height: img.height,
          updatedAt: new Date().toISOString(),
        } satisfies StoredPhoto,
        KEY,
      ),
    );
    localStorage.setItem(LQIP_KEY, makeLqip(img.source, img.width, img.height));
    img.close();
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* keep the legacy photo where it is */
  }
}

async function load() {
  const lqip = readLqip();
  emit({ url: lqip, ready: !lqip });
  try {
    await migrateLegacy();
    const rec = await run<StoredPhoto | undefined>("readonly", (s) =>
      s.get(KEY),
    );
    if (rec?.blob)
      emit({
        url: setObjectUrl(rec.blob),
        ready: true,
        width: rec.width,
        height: rec.height,
      });
    else emit({ url: readLqip(), ready: true });
  } catch {
    emit({ url: readLqip(), ready: true });
  }
}

export function useUserWallpaper(): UserWallpaper {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      if (!started) {
        started = true;
        void load();
      }
      return () => listeners.delete(cb);
    },
    () => state,
    () => state,
  );
}

/* --------------------------- image processing -------------------------- */

interface Decoded {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

async function decode(blob: Blob): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      return {
        source: bmp,
        width: bmp.width,
        height: bmp.height,
        close: () => bmp.close(),
      };
    } catch {
      /* fall back to <img> */
    }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      close: () => {},
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasFor(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function makeLqip(src: CanvasImageSource, w: number, h: number): string {
  const tw = 32;
  const th = Math.max(1, Math.round((h / w) * tw));
  const c = canvasFor(tw, th);
  c.getContext("2d")?.drawImage(src, 0, 0, tw, th);
  return c.toDataURL("image/jpeg", 0.6);
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) =>
  new Promise<Blob | null>((r) => c.toBlob(r, type, q));

export interface PreparedWallpaper {
  blob: Blob;
  lqip: string;
  width: number;
  height: number;
  /** object URL for the preview; release with URL.revokeObjectURL */
  previewUrl: string;
}

export type PrepareError = "type" | "size" | "decode";

/** Validates, orients, downsizes (max 2560 px) and re-encodes a picked image (WebP, JPEG where WebP encoding is missing). */
export async function prepareWallpaper(
  file: File,
): Promise<
  { ok: true; value: PreparedWallpaper } | { ok: false; error: PrepareError }
> {
  const type = file.type.toLowerCase();
  const byName = /\.(jpe?g|png|webp)$/i.test(file.name);
  if (!ACCEPTED_TYPES.includes(type) && !(type === "" && byName))
    return { ok: false, error: "type" };
  if (file.size > MAX_INPUT_BYTES) return { ok: false, error: "size" };
  let img: Decoded;
  try {
    img = await decode(file);
  } catch {
    return { ok: false, error: "decode" };
  }
  try {
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * k));
    const h = Math.max(1, Math.round(img.height * k));
    const c = canvasFor(w, h);
    const ctx = c.getContext("2d");
    if (!ctx) return { ok: false, error: "decode" };
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img.source, 0, 0, w, h);
    let blob = await toBlob(c, "image/webp", 0.86);
    if (!blob || blob.type !== "image/webp")
      blob = await toBlob(c, "image/jpeg", 0.88);
    if (!blob) return { ok: false, error: "decode" };
    return {
      ok: true,
      value: {
        blob,
        lqip: makeLqip(c, w, h),
        width: w,
        height: h,
        previewUrl: URL.createObjectURL(blob),
      },
    };
  } finally {
    img.close();
  }
}

/** Stores the prepared photo on this device and shows it. */
export async function saveUserWallpaper(p: PreparedWallpaper) {
  await run("readwrite", (s) =>
    s.put(
      {
        blob: p.blob,
        width: p.width,
        height: p.height,
        updatedAt: new Date().toISOString(),
      } satisfies StoredPhoto,
      KEY,
    ),
  );
  try {
    localStorage.setItem(LQIP_KEY, p.lqip);
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* LQIP is only a placeholder */
  }
  emit({
    url: setObjectUrl(p.blob),
    ready: true,
    width: p.width,
    height: p.height,
  });
}

/** Removes the photo from this device (the cloud copy is removed separately). */
export async function deleteUserWallpaper() {
  await run("readwrite", (s) => s.delete(KEY)).catch(() => {});
  try {
    localStorage.removeItem(LQIP_KEY);
    localStorage.removeItem(LEGACY_KEY);
  } catch {
    /* ignore */
  }
  setObjectUrl(null);
  emit({ url: null, ready: true });
}

/* ------------------------------- cloud --------------------------------- */

async function cloud() {
  const sb = getSupabase();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  return data.user ? { sb, path: `${data.user.id}/wallpaper` } : null;
}

export type CloudResult =
  | { ok: true }
  | { ok: false; reason: "no-account" | "no-photo" | "failed" };

/** Uploads the current photo to the user's private folder. Only called when the user asks for it. */
export async function uploadWallpaperToCloud(): Promise<CloudResult> {
  const c = await cloud().catch(() => null);
  if (!c) return { ok: false, reason: "no-account" };
  const rec = await run<StoredPhoto | undefined>("readonly", (s) =>
    s.get(KEY),
  ).catch(() => undefined);
  if (!rec?.blob) return { ok: false, reason: "no-photo" };
  const { error } = await c.sb.storage
    .from(BUCKET)
    .upload(c.path, rec.blob, {
      upsert: true,
      contentType: rec.blob.type || "image/webp",
    });
  return error ? { ok: false, reason: "failed" } : { ok: true };
}

/** On a device without the photo: downloads the copy the user saved in their account. */
export async function restoreWallpaperFromCloud(): Promise<boolean> {
  const c = await cloud().catch(() => null);
  if (!c) return false;
  const { data, error } = await c.sb.storage.from(BUCKET).download(c.path);
  if (error || !data) return false;
  const img = await decode(data).catch(() => null);
  if (!img) return false;
  const lqip = makeLqip(img.source, img.width, img.height);
  const prepared = {
    blob: data,
    lqip,
    width: img.width,
    height: img.height,
    previewUrl: "",
  };
  img.close();
  await saveUserWallpaper(prepared);
  return true;
}

export async function deleteWallpaperFromCloud(): Promise<boolean> {
  const c = await cloud().catch(() => null);
  if (!c) return false;
  const { error } = await c.sb.storage.from(BUCKET).remove([c.path]);
  return !error;
}
