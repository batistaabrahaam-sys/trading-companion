import * as React from "react";
import { cn } from "@/lib/utils";

export type GlassLevel = "subtle" | "standard" | "premium" | "floating";
const LEVEL: Record<GlassLevel, string> = { subtle: "glass-subtle", standard: "", premium: "glass-premium", floating: "glass-floating" };

/** GlassCard: a Liquid Glass surface. `level` picks the strength (see the levels in globals.css). */
export function GlassPanel({
  className,
  as: Tag = "section",
  level = "standard",
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: "section" | "div" | "article" | "aside"; level?: GlassLevel }) {
  return <Tag className={cn("glass p-4 sm:p-5", LEVEL[level], className)} {...props} />;
}
export const GlassCard = GlassPanel;

export function PanelHeader({
  title,
  icon,
  action,
  subtitle,
  className,
}: {
  title: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  subtitle?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("relative mb-3.5 flex items-start justify-between gap-3", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && (
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-white/8 bg-white/[0.04] text-accent [&_svg]:size-4">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 className="truncate font-display text-[15px] font-semibold tracking-tight text-fg">{title}</h2>
          {subtitle && <p className="truncate text-xs text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
    </header>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center text-center", compact ? "gap-2 py-5" : "gap-3 py-12", className)}>
      {icon && (
        <div className="relative grid size-11 place-items-center rounded-2xl border border-white/8 bg-white/[0.03] text-muted [&_svg]:size-5">
          <div className="absolute inset-0 rounded-2xl bg-accent/10 blur-xl" />
          <span className="relative">{icon}</span>
        </div>
      )}
      <div className="space-y-1">
        <p className="text-sm font-medium text-fg/90">{title}</p>
        {description && <p className="mx-auto max-w-xs text-xs leading-relaxed text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} aria-hidden />;
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando">
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-4 w-80" />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-44 rounded-[var(--radius)]" />
        ))}
      </div>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="glass flex flex-col items-center gap-3 p-6 text-center">
      <p className="text-sm font-medium text-danger">Algo salió mal</p>
      <p className="max-w-sm text-xs text-muted">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="text-xs font-medium text-accent hover:underline">
          Reintentar
        </button>
      )}
    </div>
  );
}
