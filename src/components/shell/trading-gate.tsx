"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { EyeOff } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { isTradingPath } from "@/lib/trading-mode";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/panel";

/** Old links and bookmarks to a trading page, when trading is turned off, explain why it is not there. */
export function TradingGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const hydrated = useHydrated();
  const on = useAppStore((s) => s.settings.showTrading);
  const setSettings = useAppStore((s) => s.setSettings);
  if (!hydrated || on || !isTradingPath(pathname)) return children;
  return (
    <GlassPanel className="mx-auto mt-10 max-w-md p-8 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-white/8 bg-white/[0.04] text-accent">
        <EyeOff className="size-5" />
      </span>
      <h1 className="mt-4 font-display text-xl font-semibold tracking-tight">Trading está oculto</h1>
      <p className="mt-2 text-sm text-muted">Lo apagaste en Configuración. Tus datos siguen guardados.</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button variant="primary" onClick={() => setSettings({ showTrading: true })}>
          Mostrar trading
        </Button>
        <Button asChild variant="glass">
          <Link href="/app">Ir a Inicio</Link>
        </Button>
      </div>
    </GlassPanel>
  );
}
