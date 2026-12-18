"use client";

import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { useAppStore } from "@/lib/store";
import { hydrateStore, useHydrated } from "@/lib/store/hooks";
import { useChat } from "@/lib/ai/chat";
import { applyLook, themeMode } from "@/lib/appearance";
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
  useEffect(() => {
    if (!hydrated) return;
    const d = document.documentElement;
    const url = applyLook(d, { theme, accent, reduceMotion, appearance }, photo.url);
    publishWallpaper(url);
    // browser chrome (mobile address bar, PWA title bar) follows the mode
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", `rgb(${getComputedStyle(d).getPropertyValue("--bg").trim().replace(/ +/g, ",")})`);
  }, [hydrated, theme, accent, reduceMotion, appearance, photo.url]);
  return null;
}

function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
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
      <WidgetBridge />
      <ExtensionSnapshotBridge />
      <FloatingWidgetHost />
      {children}
      <Toaster
        theme={mode === "light" ? "light" : "dark"}
        position="top-center"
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
