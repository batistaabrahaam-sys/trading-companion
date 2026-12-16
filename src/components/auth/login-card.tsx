"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { motion } from "framer-motion";
import { HardDrive, Loader2, Mail, KeyRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useAppStore } from "@/lib/store";
import { Logo } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";

type Mode = "signin" | "signup" | "magic";

export function LoginCard() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/app") ? params.get("next")! : "/app";
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error") ? "No se pudo completar el inicio de sesión." : null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setLoading(true);
    setError(null);
    setInfo(null);
    const redirect = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    try {
      if (mode === "magic") {
        const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        setInfo("Te enviamos un enlace de acceso. Revisa tu correo.");
      } else if (mode === "signup") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
        if (error) throw error;
        if (data.session) router.replace(next);
        else setInfo("Cuenta creada. Confirma tu correo para continuar.");
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(next);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error de autenticación");
    } finally {
      setLoading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      className="glass glass-strong relative w-full max-w-md !rounded-3xl p-6 sm:p-8"
    >
      <div className="pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full bg-accent/20 blur-3xl" />
      <Link href="/" className="relative">
        <Logo />
      </Link>
      <h1 className="relative mt-6 font-display text-2xl font-semibold tracking-tight">Entra a tu centro de control</h1>
      <p className="relative mt-1 text-sm text-muted">
        {isSupabaseConfigured ? "Sincroniza tus sesiones, reglas y notas entre dispositivos." : "La sincronización en la nube no está configurada en este servidor."}
      </p>

      {isSupabaseConfigured ? (
        <form onSubmit={submit} className="relative mt-6 space-y-4">
          <Segmented<Mode>
            value={mode}
            onChange={(m) => {
              setMode(m);
              setError(null);
              setInfo(null);
            }}
            className="w-full"
            options={[
              { value: "signin", label: "Entrar" },
              { value: "signup", label: "Crear cuenta" },
              { value: "magic", label: "Enlace" },
            ]}
          />
          <Field label="Email">
            <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@email.com" />
          </Field>
          {mode !== "magic" && (
            <Field label="Contraseña" hint={mode === "signup" ? "Mínimo 8 caracteres" : undefined}>
              <Input type="password" required minLength={mode === "signup" ? 8 : undefined} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          )}
          {error && <p role="alert" className="rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>}
          {info && <p className="rounded-xl border border-accent/25 bg-accent/10 px-3 py-2 text-xs text-accent">{info}</p>}
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : mode === "magic" ? <Mail /> : <KeyRound />}
            {mode === "signin" ? "Entrar" : mode === "signup" ? "Crear cuenta" : "Enviar enlace"}
          </Button>
        </form>
      ) : (
        <div className="relative mt-6 space-y-4">
          <div className="glass-inset rounded-2xl p-4 text-sm text-muted">
            <p className="flex items-center gap-2 font-medium text-fg">
              <HardDrive className="size-4 text-accent" /> Modo local
            </p>
            <p className="mt-1.5 text-xs leading-relaxed">Tus datos se guardan en este navegador. Podrás exportarlos desde Ajustes. Para sincronizar entre dispositivos, configura Supabase (README).</p>
          </div>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => {
              useAppStore.getState().setOnboarded(true);
              router.push("/app");
            }}
          >
            Continuar en modo local
          </Button>
        </div>
      )}
    </motion.div>
  );
}
