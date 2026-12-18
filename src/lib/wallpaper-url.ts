"use client";

import { useSyncExternalStore } from "react";

/** The wallpaper URL that applyLook() resolved (gallery path, photo object URL or null); read by the background layer. */
let current: string | null = null;
let published = false;
const listeners = new Set<() => void>();

export function publishWallpaper(url: string | null) {
  if (published && url === current) return;
  published = true;
  current = url;
  for (const l of listeners) l();
}

export function useWallpaperUrl(): { url: string | null; published: boolean } {
  const url = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => null,
  );
  const ready = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => published,
    () => false,
  );
  return { url, published: ready };
}
