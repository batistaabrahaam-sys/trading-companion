"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Loader2,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { GlassPanel } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { CheckButton } from "@/components/ui/checkbox";
import { sb, useRefreshAccount } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { SOCIAL_TOPICS } from "@/lib/social/topics";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export const COMMUNITY_RULES = [
  "Respeta a las demás personas. Sin insultos, acoso ni discriminación.",
  "Nada de promesas de rentabilidad, «señales» de pago ni esquemas para hacerse rico.",
  "No pidas dinero, criptomonedas, claves ni acceso a cuentas de bróker.",
  "No compartas datos personales tuyos ni de otras personas.",
  "No te hagas pasar por otra persona, marca o equipo de soporte.",
  "Comparte para enseñar y aprender. Si algo no está bien, denúncialo.",
];

const USERNAME = /^[a-z0-9_]{3,20}$/;

function suggestUsername(name: string) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
}

/** Joining Social Hub: profile basics, age check (14+) and community rules. */
export function SocialOnboarding() {
  const localName = useAppStore((s) => s.settings.displayName);
  const refresh = useRefreshAccount();
  const [name, setName] = useState(localName);
  const [username, setUsername] = useState(() => suggestUsername(localName));
  const [birth, setBirth] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);

  const uname = username.trim().toLowerCase();
  const valid = USERNAME.test(uname);
  const taken = useQuery({
    queryKey: ["social", "username-free", uname],
    enabled: valid,
    queryFn: async () => {
      const { data } = await sb()
        .from("social_profiles")
        .select("id")
        .eq("username", uname)
        .maybeSingle();
      return !!data;
    },
    staleTime: 10_000,
  });

  const today = new Date().toISOString().slice(0, 10);
  const ready = name.trim() && valid && !taken.data && birth && rules && !busy;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    const { error } = await sb().rpc("social_onboard", {
      p_username: uname,
      p_display_name: name.trim(),
      p_birth_date: birth,
      p_interests: topics,
    });
    setBusy(false);
    if (error) {
      toast.error(socialErrorMessage(error));
      return;
    }
    toast.success("¡Bienvenido a Social Hub!");
    await refresh();
  }

  return (
    <div className="mx-auto max-w-2xl py-4" data-testid="social-onboarding">
      <GlassPanel level="premium" className="p-6 sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-2xl border border-white/10 bg-accent/10 text-accent">
            <UsersRound className="size-6" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              Únete a Social Hub
            </h1>
            <p className="text-sm text-muted">
              La comunidad para aprender trading con otras personas.
            </p>
          </div>
        </div>

        <form onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre visible">
              <Input
                value={name}
                maxLength={40}
                required
                onChange={(e) => setName(e.target.value)}
                data-testid="onb-name"
              />
            </Field>
            <Field
              label="Nombre de usuario"
              hint="3-20 caracteres: letras minúsculas, números y _"
            >
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted">
                  @
                </span>
                <Input
                  value={username}
                  maxLength={20}
                  required
                  className="pl-7"
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  aria-invalid={!!username && (!valid || !!taken.data)}
                  data-testid="onb-username"
                />
              </div>
              {username && !valid && (
                <p className="mt-1 text-xs text-danger">
                  Usa solo minúsculas, números y _ (3-20).
                </p>
              )}
              {valid && taken.data && (
                <p className="mt-1 text-xs text-danger">
                  Ese nombre ya está en uso.
                </p>
              )}
            </Field>
          </div>

          <Field
            label="Fecha de nacimiento"
            hint="Solo se usa para proteger a menores. No se muestra ni se guarda: guardamos únicamente la fecha en que cumples 18."
          >
            <Input
              type="date"
              value={birth}
              max={today}
              required
              onChange={(e) => setBirth(e.target.value)}
              data-testid="onb-birth"
            />
          </Field>

          <div>
            <p className="mb-2 text-sm font-medium">
              ¿Qué te interesa?{" "}
              <span className="font-normal text-muted">(opcional)</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {SOCIAL_TOPICS.map((t) => {
                const on = topics.includes(t.slug);
                return (
                  <button
                    key={t.slug}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setTopics((v) =>
                        on ? v.filter((x) => x !== t.slug) : [...v, t.slug],
                      )
                    }
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-xs font-medium transition",
                      on
                        ? "border-accent/40 bg-accent/15 text-accent"
                        : "border-white/10 bg-white/[0.03] text-muted hover:text-fg",
                    )}
                  >
                    {on && <Check className="mr-1 inline size-3" />}
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="glass-inset space-y-2 rounded-2xl p-4">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck className="size-4 text-accent" /> Normas de la
              comunidad
            </p>
            <ul className="space-y-1.5 text-[13px] text-fg/80">
              {COMMUNITY_RULES.map((r) => (
                <li key={r} className="flex gap-2">
                  <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" />
                  {r}
                </li>
              ))}
            </ul>
            <p className="pt-1 text-xs text-muted">
              Si tienes entre 14 y 17 años tu cuenta será protegida: privada,
              mensajes solo con seguidores mutuos y oculta en sugerencias.
            </p>
            <label className="flex cursor-pointer items-center gap-2.5 pt-2 text-sm">
              <CheckButton
                checked={rules}
                onChange={() => setRules((v) => !v)}
                label="Acepto las normas"
              />
              Acepto las normas de la comunidad
            </label>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            disabled={!ready}
            data-testid="onb-submit"
          >
            {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
            Crear mi perfil social
          </Button>
        </form>
      </GlassPanel>
    </div>
  );
}
