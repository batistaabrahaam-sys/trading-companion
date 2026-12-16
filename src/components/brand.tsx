import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="rgb(255 255 255 / 0.04)" stroke="rgb(255 255 255 / 0.12)" />
      <path d="M8 21.5 13 15l4 3.5L24 10" fill="none" stroke="rgb(var(--accent))" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="10" r="2.2" fill="rgb(var(--accent))" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-[15px] font-semibold tracking-tight">
        Trading <span className="text-accent">Companion</span>
      </span>
    </span>
  );
}
