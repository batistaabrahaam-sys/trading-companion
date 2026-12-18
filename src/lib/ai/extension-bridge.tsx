"use client";

import { useEffect } from "react";
import { useHydrated } from "@/lib/store/hooks";
import { buildSnapshot } from "./chat";

/**
 * Lets the Penguin Companion Chrome extension reuse the exact AI snapshot the
 * in-app chat sends. The extension's content script (same page, isolated
 * world) dispatches `tc:request-snapshot`; the app answers with `tc:snapshot`.
 * Only this page's own scripts can see these DOM events.
 */
export function ExtensionSnapshotBridge() {
  const hydrated = useHydrated();
  useEffect(() => {
    if (!hydrated) return;
    const answer = () => {
      const detail = JSON.stringify({ v: 1, syncedAt: new Date().toISOString(), snapshot: buildSnapshot() });
      window.dispatchEvent(new CustomEvent("tc:snapshot", { detail }));
    };
    window.addEventListener("tc:request-snapshot", answer);
    return () => window.removeEventListener("tc:request-snapshot", answer);
  }, [hydrated]);
  return null;
}
