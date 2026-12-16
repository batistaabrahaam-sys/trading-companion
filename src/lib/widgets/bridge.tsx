"use client";

import { useEffect } from "react";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { subscribeFocusTimer } from "@/lib/focus/timer";
import { snapshotNow } from "./use-snapshot";

/** Cache Storage location shared with public/sw.js (same origin only). */
export const WIDGET_CACHE = "tc-widgets";
export const SNAPSHOT_URL = "/widgets/snapshot.json";

export async function publishSnapshot() {
  if (typeof caches === "undefined") return false;
  const snap = snapshotNow();
  const cache = await caches.open(WIDGET_CACHE);
  await cache.put(
    SNAPSHOT_URL,
    new Response(JSON.stringify(snap), { headers: { "content-type": "application/json", "cache-control": "no-store" } }),
  );
  navigator.serviceWorker?.controller?.postMessage({ type: "widgets:refresh" });
  return true;
}

/**
 * Keeps the snapshot that OS widget hosts read (Windows Widgets Board via the
 * service worker) up to date while the app is open: on data changes
 * (debounced) and every minute. When the app is closed the OS decides how
 * often widgets refresh; they then show this last cached snapshot.
 */
export function WidgetBridge() {
  const hydrated = useHydrated();
  useEffect(() => {
    if (!hydrated || typeof caches === "undefined" || !("serviceWorker" in navigator)) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void publishSnapshot().catch(() => {}), 1500);
    };
    schedule();
    const unsub = useAppStore.subscribe(schedule);
    const unsubFocus = subscribeFocusTimer(schedule);
    const tick = setInterval(() => void publishSnapshot().catch(() => {}), 60_000);
    const onVisible = () => document.visibilityState === "hidden" && void publishSnapshot().catch(() => {});
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      unsub();
      unsubFocus();
      clearInterval(tick);
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [hydrated]);
  return null;
}
