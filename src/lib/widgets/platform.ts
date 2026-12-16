"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

export type OS = "android" | "ios" | "windows" | "macos" | "linux" | "other";
export type Browser = "edge" | "chrome" | "samsung" | "safari" | "firefox" | "other";

export interface PlatformInfo {
  os: OS;
  browser: Browser;
  mobile: boolean;
  standalone: boolean;
  /** Document Picture-in-Picture (always-on-top floating window) */
  floating: boolean;
}

export const OS_LABEL: Record<OS, string> = {
  android: "Android",
  ios: "iPhone / iPad",
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  other: "Otro sistema",
};
export const BROWSER_LABEL: Record<Browser, string> = {
  edge: "Edge",
  chrome: "Chrome",
  samsung: "Samsung Internet",
  safari: "Safari",
  firefox: "Firefox",
  other: "navegador",
};

export function detectPlatform(): PlatformInfo {
  const ua = navigator.userAgent;
  const touchMac = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1; // iPadOS reports as Mac
  const os: OS = /Android/i.test(ua)
    ? "android"
    : /iPhone|iPad|iPod/.test(ua) || touchMac
      ? "ios"
      : /Windows/.test(ua)
        ? "windows"
        : /Macintosh|Mac OS X/.test(ua)
          ? "macos"
          : /Linux|CrOS/.test(ua)
            ? "linux"
            : "other";
  const browser: Browser = /Edg\//.test(ua)
    ? "edge"
    : /SamsungBrowser/.test(ua)
      ? "samsung"
      : /Firefox|FxiOS/.test(ua)
        ? "firefox"
        : /Chrome|CriOS|Chromium/.test(ua)
          ? "chrome"
          : /Safari/.test(ua)
            ? "safari"
            : "other";
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const mobile = os === "android" || os === "ios";
  return { os, browser, mobile, standalone, floating: !mobile && "documentPictureInPicture" in window };
}

const noop = () => () => {};
let platformCache: PlatformInfo | null = null;
/** null on the server / first render. */
export function usePlatform(): PlatformInfo | null {
  return useSyncExternalStore(
    noop,
    () => (platformCache ??= detectPlatform()),
    () => null,
  );
}

/* ----------------------------- install prompt ----------------------------- */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}
let deferred: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    installListeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installListeners.forEach((l) => l());
  });
}

export function useInstallPrompt() {
  const available = useSyncExternalStore(
    (cb) => {
      installListeners.add(cb);
      return () => installListeners.delete(cb);
    },
    () => deferred !== null,
    () => false,
  );
  return {
    available,
    prompt: async () => {
      if (!deferred) return "unavailable" as const;
      await deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      installListeners.forEach((l) => l());
      return outcome;
    },
  };
}

/* ---------------------- Windows Widgets Board status ---------------------- */

export interface BoardStatus {
  /** service worker controls this page */
  sw: boolean;
  /** the browser exposes the Widgets API to the service worker (Edge on Windows 11) */
  supported: boolean;
  installed: Partial<Record<string, number>>;
}

export async function queryBoardStatus(timeoutMs = 2500): Promise<BoardStatus> {
  const ctrl = typeof navigator !== "undefined" ? navigator.serviceWorker?.controller : null;
  if (!ctrl) return { sw: false, supported: false, installed: {} };
  return new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve({ sw: true, supported: false, installed: {} }), timeoutMs);
    ch.port1.onmessage = (e) => {
      clearTimeout(t);
      const d = e.data as { supported?: boolean; installed?: Record<string, number> };
      resolve({ sw: true, supported: !!d.supported, installed: d.installed ?? {} });
    };
    ctrl.postMessage({ type: "widgets:status" }, [ch.port2]);
  });
}

export function useBoardStatus() {
  const [status, setStatus] = useState<BoardStatus | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    void queryBoardStatus().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, [n]);
  return { status, refresh: () => setN((x) => x + 1) };
}
