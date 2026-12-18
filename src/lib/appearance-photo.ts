"use client";

import { useSyncExternalStore } from "react";

/**
 * Custom background photo. It stays on this device only (localStorage), never
 * synced to Supabase: it can be large and it is personal.
 */
export const PHOTO_KEY = "tc-bg-photo";
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return localStorage.getItem(PHOTO_KEY);
  } catch {
    return null;
  }
}

function emit() {
  for (const l of listeners) l();
}

export function useBackgroundPhoto(): string | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      const onStorage = (e: StorageEvent) => e.key === PHOTO_KEY && cb();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", onStorage);
      };
    },
    read,
    () => null,
  );
}

export function clearBackgroundPhoto() {
  try {
    localStorage.removeItem(PHOTO_KEY);
  } catch {}
  emit();
}

/** Downscale to at most 1920px and re-encode as JPEG so it fits in localStorage. */
export async function saveBackgroundPhoto(file: File): Promise<void> {
  if (!file.type.startsWith("image/")) throw new Error("El archivo no es una imagen.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.82;
  let url = canvas.toDataURL("image/jpeg", quality);
  while (url.length > 1_400_000 && quality > 0.45) {
    quality -= 0.12;
    url = canvas.toDataURL("image/jpeg", quality);
  }
  try {
    localStorage.setItem(PHOTO_KEY, url);
  } catch {
    throw new Error("La imagen es demasiado grande para guardarla en este dispositivo.");
  }
  emit();
}
