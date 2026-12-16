"use client";

import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "sonner";
import { useAppStore } from "@/lib/store";
import { hydrateStore, useHydrated } from "@/lib/store/hooks";
import { useChat } from "@/lib/ai/chat";
import { WidgetBridge } from "@/lib/widgets/bridge";
import { ExtensionSnapshotBridge } from "@/lib/ai/extension-bridge";
import { FloatingWidgetHost } from "@/components/widgets/floating-host";

function ThemeSync() {
  const hydrated = useHydrated();
  const theme = useAppStore((s) => s.settings.theme);
  const accent = useAppStore((s) => s.settings.accent);
  const reduce = useAppStore((s) => s.settings.reduceMotion);
  useEffect(() => {
    if (!hydrated) return;
    const d = document.documentElement;
    d.dataset.theme = theme;
    d.dataset.accent = accent;
    d.dataset.reduceMotion = String(reduce);
  }, [hydrated, theme, accent, reduce]);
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
  const reduce = useAppStore((s) => s.settings.reduceMotion);
  return (
    <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <ThemeSync />
      <ServiceWorker />
      <WidgetBridge />
      <ExtensionSnapshotBridge />
      <FloatingWidgetHost />
      {children}
      <Toaster
        theme="dark"
        position="top-center"
        toastOptions={{
          classNames: {
            toast: "!glass !glass-strong !rounded-2xl !text-fg !border-white/10",
            description: "!text-muted",
          },
        }}
      />
    </MotionConfig>
  );
}
