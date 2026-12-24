"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { NAV_TREE, isGroup } from "@/lib/nav";
import { useHydrated, useShowTrading } from "@/lib/store/hooks";
import { PageHeader } from "@/components/shell/page-header";
import { SessionClocksWidget } from "@/components/dashboard/widgets/session-clocks";

const TOOLS = (NAV_TREE.filter(isGroup).find((g) => g.id === "tools")?.children ?? []).filter((t) => t.href !== "/app/tools");

/** Secondary tools, out of the dashboard but one tap away. */
export function ToolsView() {
  const hydrated = useHydrated();
  const trading = useShowTrading();
  return (
    <div>
      <PageHeader eyebrow="Herramientas" title="Herramientas" description="Todo lo que apoya tu día, sin saturar el inicio." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {TOOLS.map((t, i) => {
          const Icon = t.icon;
          return (
            <motion.div key={t.href} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
              <Link href={t.href} className="glass group flex h-full items-center gap-4 p-4 hover:border-accent/30 sm:p-5">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/8 bg-white/[0.04] text-accent">
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[15px] font-semibold">{t.label}</p>
                  <p className="text-xs text-muted">{t.hint}</p>
                </div>
                <ArrowRight className="size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
              </Link>
            </motion.div>
          );
        })}
      </div>
      <div className="mt-4 max-w-xl">{hydrated && trading && <SessionClocksWidget />}</div>
    </div>
  );
}
