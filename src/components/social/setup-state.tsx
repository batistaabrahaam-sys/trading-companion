"use client";

import Link from "next/link";
import { CloudOff, Database, LogIn, RefreshCw, UsersRound } from "lucide-react";
import { GlassPanel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import type { SocialStatus } from "@/lib/social/account";

/** What Social Hub needs before it can work, said plainly. */
export function SocialSetupState({
  status,
  onRetry,
}: {
  status: Exclude<SocialStatus, "ready" | "onboarding" | "loading">;
  onRetry?: () => void;
}) {
  const copy = {
    unconfigured: {
      icon: <CloudOff />,
      title: "Social Hub necesita la nube activada",
      body: "Social Hub es una red social: tus publicaciones, mensajes y comunidades se guardan en Supabase para que otras personas puedan verlas. Esta instalación funciona en modo local, así que todavía no está disponible.",
      steps: [
        "Crea un proyecto en Supabase (gratuito).",
        "Aplica en orden las migraciones de supabase/migrations (0001 a 0013).",
        "Añade NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en las variables de compilación de Cloudflare y vuelve a desplegar.",
      ],
    },
    "needs-migration": {
      icon: <Database />,
      title: "Faltan las tablas de Social Hub",
      body: "La cuenta en la nube está activa, pero la base de datos todavía no tiene las tablas de Social Hub.",
      steps: [
        "Abre el editor SQL de tu proyecto de Supabase.",
        "Ejecuta en orden las migraciones 0007 a 0013 de supabase/migrations.",
        "Vuelve aquí y pulsa «Reintentar».",
      ],
    },
    "signed-out": {
      icon: <LogIn />,
      title: "Inicia sesión para entrar en Social Hub",
      body: "Necesitas una cuenta para publicar, seguir a otras personas y escribir mensajes.",
      steps: [],
    },
    error: {
      icon: <RefreshCw />,
      title: "No se pudo cargar Social Hub",
      body: "Puede ser un problema de conexión. Revisa tu red y vuelve a intentarlo.",
      steps: [],
    },
  }[status];

  return (
    <div
      className="mx-auto max-w-xl py-6"
      data-testid={`social-state-${status}`}
    >
      <GlassPanel level="premium" className="space-y-5 p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl border border-white/10 bg-accent/10 text-accent [&_svg]:size-5">
            {copy.icon}
          </span>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.16em] text-accent uppercase">
              <UsersRound className="size-3.5" /> Social Hub
            </p>
            <h1 className="font-display text-xl font-semibold tracking-tight">
              {copy.title}
            </h1>
          </div>
        </div>
        <p className="text-sm leading-relaxed text-muted">{copy.body}</p>
        {copy.steps.length > 0 && (
          <ol className="space-y-2 text-sm">
            {copy.steps.map((s, i) => (
              <li key={s} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-xs font-semibold text-accent">
                  {i + 1}
                </span>
                <span className="pt-0.5 text-fg/85">{s}</span>
              </li>
            ))}
          </ol>
        )}
        <div className="flex flex-wrap gap-2">
          {status === "signed-out" && (
            <Button asChild variant="primary">
              <Link href="/login?next=/app/social">
                <LogIn /> Iniciar sesión
              </Link>
            </Button>
          )}
          {(status === "needs-migration" || status === "error") && onRetry && (
            <Button variant="primary" onClick={onRetry}>
              <RefreshCw /> Reintentar
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link href="/app">Volver al inicio</Link>
          </Button>
        </div>
      </GlassPanel>
    </div>
  );
}
