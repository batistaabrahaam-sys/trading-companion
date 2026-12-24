"use client";

import Link from "next/link";
import { ClipboardCheck, ArrowRight } from "lucide-react";
import { useHydrated, useShowTrading } from "@/lib/store/hooks";
import { PageHeader } from "@/components/shell/page-header";
import { PageSkeleton } from "@/components/ui/panel";
import { GoalsWidget } from "@/components/dashboard/widgets/goals";
import { HabitsWidget } from "@/components/dashboard/widgets/habits";
import { RemindersWidget } from "@/components/dashboard/widgets/reminders";

/** Daily routine in one place: goals, habit streaks, reminders and the pre-session checklist. */
export function RoutinesView() {
  const hydrated = useHydrated();
  const trading = useShowTrading();
  if (!hydrated) return <PageSkeleton />;
  return (
    <div>
      <PageHeader eyebrow="Rutinas" title="Tu rutina diaria" description="Objetivos del día, constancia de hábitos y recordatorios." />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
        <GoalsWidget />
        <RemindersWidget />
        <HabitsWidget />
      </div>
      {trading && (
      <Link href="/app/sessions" className="glass group mt-4 flex items-center gap-4 p-4 hover:border-accent/30 sm:p-5">
        <span className="grid size-10 place-items-center rounded-xl border border-white/8 bg-white/[0.04] text-accent">
          <ClipboardCheck className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[15px] font-semibold">Checklist pre-sesión</p>
          <p className="text-xs text-muted">Se configura en cada sesión de mercado.</p>
        </div>
        <ArrowRight className="size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
      </Link>
      )}
    </div>
  );
}
