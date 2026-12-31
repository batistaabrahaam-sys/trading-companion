"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { useAppStore } from "@/lib/store";
import { hydrateStore, useHydrated } from "@/lib/store/hooks";
import { useChat } from "@/lib/ai/chat";
import { applyLook, readingLook, readingSurfaces, themeMode } from "@/lib/appearance";
import { isSocialPath } from "@/lib/social/nav";
import { useUserWallpaper } from "@/lib/wallpaper-store";
import { publishWallpaper } from "@/lib/wallpaper-url";
import { PerformanceManager } from "@/components/perf-manager";
import { WidgetBridge } from "@/lib/widgets/bridge";
import { ExtensionSnapshotBridge } from "@/lib/ai/extension-bridge";
import { FloatingWidgetHost } from "@/components/widgets/floating-host";

function ThemeSync() {
  const hydrated = useHydrated();
  const theme = useAppStore((s) => s.settings.theme);
  const accent = useAppStore((s) => s.settings.accent);
  const reduceMotion = useAppStore((s) => s.settings.reduceMotion);
  const appearance = useAppStore((s) => s.settings.appearance);
  const photo = useUserWallpaper();
  const path = usePathname();
  const plain = useAppStore((s) => (isSocialPath(path) ? s.settings.socialBg : null));
  useEffect(() => {
    if (!hydrated) return;
    const d = document.documentElement;
    const look = { theme, accent, reduceMotion, appearance };
    const url = applyLook(d, plain ? readingLook(look, plain) : look, photo.url);
    if (plain) for (const [k, v] of Object.entries(readingSurfaces(plain))) d.style.setProperty(k, v);
    publishWallpaper(url);
    // browser chrome (mobile address bar, PWA title bar) follows the mode
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", `rgb(${getComputedStyle(d).getPropertyValue("--bg").trim().replace(/ +/g, ",")})`);
  }, [hydrated, theme, accent, reduceMotion, appearance, photo.url, plain]);
  return null;
}

function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
  return null;
}

/**
 * Phones (iOS above all) keep a PWA/tab alive for days with the old JS in memory, so a deploy
 * never reached them. When the app comes back to the foreground (or every 10 min while open),
 * ask the server which build is live and reload once if it differs.
 */
function UpdateWatcher() {
  useEffect(() => {
    const mine = process.env.NEXT_PUBLIC_BUILD_ID;
    if (process.env.NODE_ENV !== "production" || !mine) return;
    let last = 0;
    const check = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 30_000) return;
      last = Date.now();
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const { build } = (await res.json()) as { build?: string };
        // don't throw away something the user is typing
        const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
        if (build && build !== mine && !typing && !document.querySelector('[role="dialog"]')) window.location.reload();
      } catch {
        /* offline: try again later */
      }
    };
    void check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    const id = window.setInterval(check, 10 * 60_000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.clearInterval(id);
    };
  }, []);
  return null;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    hydrateStore();
    void useChat.persist.rehydrate();
  }, []);
  const reduce = useAppStore((s) => s.settings.reduceMotion || !s.settings.appearance.animations);
  const mode = useAppStore((s) => themeMode(s.settings.theme));
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <ThemeSync />
      <PerformanceManager />
      <ServiceWorker />
      <UpdateWatcher />
      <WidgetBridge />
      <ExtensionSnapshotBridge />
      <FloatingWidgetHost />
      {children}
      <Toaster
        theme={mode === "light" ? "light" : "dark"}
        position="top-center"
        mobileOffset={{ top: "max(16px, var(--safe-top))" }}
        toastOptions={{
          classNames: {
            toast: "!glass !glass-floating !rounded-2xl !text-fg !border-white/10",
            description: "!text-muted",
          },
        }}
      />
    </MotionConfig>
  );
}
