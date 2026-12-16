"use client";

import { useState } from "react";
import { AlertTriangle, KeyRound } from "lucide-react";
import { cn } from "@/lib/utils";

/** Channel banner from YouTube: wide CDN rendition first, original URL as fallback. */
export function ChannelBanner({ url, className }: { url: string | null; className?: string }) {
  const [step, setStep] = useState(0);
  const src = url ? (step === 0 ? `${url}=w2120-fcrop64=1,00005a57ffffa5a8-k-c0xffffffff-no-nd-rj` : url) : null;
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-[radial-gradient(120%_120%_at_0%_0%,rgb(var(--accent)/0.25),transparent_60%),linear-gradient(135deg,rgb(var(--bg-2)),rgb(var(--bg)))]",
        className,
      )}
    >
      {src && step < 2 && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" onError={() => setStep((s) => s + 1)} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/30 to-transparent" />
    </div>
  );
}

export function Avatar({ url, name, className }: { url: string | null; name: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  return url && !broken ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={`Foto de perfil de ${name}`}
      referrerPolicy="no-referrer"
      className={cn("rounded-full object-cover", className)}
      onError={() => setBroken(true)}
    />
  ) : (
    <span aria-label={name} className={cn("grid place-items-center rounded-full bg-white/[0.06] font-display font-semibold text-muted", className)}>
      {name.replace(/^@/, "").slice(0, 1).toUpperCase() || "?"}
    </span>
  );
}

export function Notice({
  tone = "warn",
  title,
  children,
  icon,
}: {
  tone?: "warn" | "info";
  title: string;
  children?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className={cn("flex gap-3 rounded-2xl border p-3.5 text-sm", tone === "warn" ? "border-orange/25 bg-orange/[0.07]" : "border-accent/20 bg-accent/[0.06]")}
    >
      <span className={cn("mt-0.5 shrink-0 [&_svg]:size-4", tone === "warn" ? "text-orange" : "text-accent")}>{icon ?? <AlertTriangle />}</span>
      <div className="min-w-0 space-y-1">
        <p className="font-medium text-fg">{title}</p>
        {children && <div className="text-xs leading-relaxed text-muted">{children}</div>}
      </div>
    </div>
  );
}

export function MissingKey({ name, what }: { name: string; what: string }) {
  return (
    <Notice title={`Falta configurar ${name}`} icon={<KeyRound />}>
      {what} Añade la variable <code className="rounded bg-white/10 px-1 py-0.5 text-fg">{name}</code> en el servidor (Cloudflare → Workers → trading-companion
      → Settings → Variables and Secrets) y vuelve a desplegar.
    </Notice>
  );
}

export const compact = (n: number | null | undefined) =>
  n == null
    ? null
    : new Intl.NumberFormat("es", {
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(n);

export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
