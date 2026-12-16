"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { focusActions } from "@/lib/focus/timer";
import type { WidgetActions } from "@/components/widgets/widget-view";
import type { WidgetSnapshot } from "./snapshot";

/** Real actions for widgets rendered inside the app (preview, floating window, compact view). */
export function useWidgetActions(snap: WidgetSnapshot | null, opts: { onOpen?: () => void } = {}): WidgetActions {
  const router = useRouter();
  const { onOpen } = opts;
  const pool = snap?.widgets.rule?.pool;
  const current = snap?.widgets.rule?.rule?.id;
  return useMemo(
    () => ({
      open: (href: string) => {
        onOpen?.();
        router.push(href);
      },
      nextRule: () => {
        if (!pool?.length) return;
        const i = pool.findIndex((r) => r.id === current);
        const next = pool[(i + 1) % pool.length];
        const s = useAppStore.getState();
        s.setSettings({ widgetStudio: { ...s.settings.widgetStudio, rule: { ...s.settings.widgetStudio.rule, ruleId: next.id } } });
      },
      focusStart: () => focusActions.start(useAppStore.getState().settings.focusMinutes),
      focusPause: () => focusActions.pause(useAppStore.getState().settings.focusMinutes),
      focusReset: () => focusActions.reset(useAppStore.getState().settings.focusMinutes),
    }),
    [router, pool, current, onOpen],
  );
}
