import { cn } from "@/lib/utils";
import type { AccentName, Priority } from "@/types/domain";

const tone = {
  emerald: "bg-emerald/12 text-emerald border-emerald/25",
  blue: "bg-blue/12 text-blue border-blue/25",
  cyan: "bg-cyan/12 text-cyan border-cyan/25",
  violet: "bg-violet/12 text-violet border-violet/25",
  orange: "bg-orange/12 text-orange border-orange/25",
  danger: "bg-danger/12 text-danger border-danger/25",
  neutral: "bg-white/[0.05] text-muted border-white/10",
  accent: "bg-accent/12 text-accent border-accent/25",
} as const;

export type Tone = keyof typeof tone;

export function Badge({ children, tone: t = "neutral", className }: { children: React.ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={cn("inline-flex h-5.5 items-center gap-1 rounded-full border px-2 text-[11px] font-medium leading-none", tone[t], className)}>
      {children}
    </span>
  );
}

export const PRIORITY_META: Record<Priority, { label: string; tone: Tone; dot: string }> = {
  high: { label: "Alta", tone: "danger", dot: "bg-danger" },
  medium: { label: "Media", tone: "orange", dot: "bg-orange" },
  low: { label: "Baja", tone: "emerald", dot: "bg-emerald" },
};

export function PriorityPill({ priority }: { priority: Priority }) {
  const m = PRIORITY_META[priority];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Badge tone={m.tone}>{m.label}</Badge>
      <span className={cn("size-1.5 rounded-full shadow-[0_0_8px_currentColor]", m.dot)} />
    </span>
  );
}

export const ACCENT_DOT: Record<AccentName, string> = {
  blue: "bg-blue",
  emerald: "bg-emerald",
  cyan: "bg-cyan",
  violet: "bg-violet",
  orange: "bg-orange",
  gold: "bg-gold",
};
export const ACCENT_TEXT: Record<AccentName, string> = {
  blue: "text-blue",
  emerald: "text-emerald",
  cyan: "text-cyan",
  violet: "text-violet",
  orange: "text-orange",
  gold: "text-gold",
};
export const ACCENT_RGB: Record<AccentName, string> = {
  blue: "var(--blue)",
  emerald: "var(--emerald)",
  cyan: "var(--cyan)",
  violet: "var(--violet)",
  orange: "var(--orange)",
  gold: "var(--gold)",
};
