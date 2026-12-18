"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { useHydrated, useNow } from "@/lib/store/hooks";
import { useWidgetSnapshot } from "@/lib/widgets/use-snapshot";
import { useWidgetActions } from "@/lib/widgets/actions";
import { SyncEngine } from "@/lib/sync/engine";
import type { StudioWidgetKind } from "@/lib/widgets/config";
import { WidgetView } from "./widget-view";

/**
 * Compact view of one widget at /w/<kind>. It is a regular page of the app
 * (live data, works offline from the local store); installed on the home
 * screen it opens straight to this view. It is NOT an OS widget.
 */
export function CompactWidget({ kind }: { kind: StudioWidgetKind }) {
  const hydrated = useHydrated();
  const now = useNow(1000);
  const snap = useWidgetSnapshot(hydrated ? now : null);
  const actions = useWidgetActions(snap);
  return (
    <div className="app-backdrop flex min-h-dvh flex-col items-center justify-center px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="noise pointer-events-none fixed inset-0 opacity-60" aria-hidden />
      <main className="relative w-full max-w-sm">
        <div className="h-56">
          <WidgetView kind={kind} snap={snap} now={hydrated ? now : null} actions={actions} className="h-full" />
        </div>
        <Link href="/app" className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg">
          <ArrowLeft className="size-3.5" /> Abrir Penguin Companion
        </Link>
      </main>
      <SyncEngine />
    </div>
  );
}
