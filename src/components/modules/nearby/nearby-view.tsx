"use client";

import { EyeOff, MapPin, ShieldCheck, UserRound } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

const PROMISES = [
  { icon: MapPin, title: "Solo tu zona", text: "Se mostrará un área aproximada, nunca tu dirección ni tu punto exacto." },
  { icon: EyeOff, title: "Se apaga cuando quieras", text: "Al desactivarla dejarás de aparecer para los demás." },
  { icon: ShieldCheck, title: "Tú decides", text: "Está apagada hasta que la actives, y solo verán tu perfil público." },
];

/**
 * "Personas cerca" is in development. The switch only saves the user's choice (settings.shareLocation):
 * this page does not ask for the location, store it or send it anywhere.
 */
export function NearbyView() {
  const hydrated = useHydrated();
  const on = useAppStore((s) => s.settings.shareLocation);
  const setSettings = useAppStore((s) => s.setSettings);
  if (!hydrated) return <PageSkeleton />;
  return (
    <div>
      <PageHeader
        eyebrow="Comunidad"
        title="Personas cerca"
        description="Encuentra a quienes también usan Penguin Companion en tu zona."
        actions={<Badge tone="orange">En desarrollo</Badge>}
      />
      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <GlassPanel className="grid place-items-center overflow-hidden py-10 sm:py-14">
          <div className="relative grid aspect-square w-full max-w-80 place-items-center" aria-hidden>
            {[100, 72, 44].map((s) => (
              <span key={s} className={cn("absolute rounded-full border transition-colors duration-500", on ? "border-accent/35" : "border-white/10")} style={{ width: `${s}%`, height: `${s}%` }} />
            ))}
            <span className={cn("absolute size-full rounded-full transition-opacity duration-500", on ? "opacity-100" : "opacity-0")} style={{ background: "radial-gradient(closest-side, rgb(var(--accent) / 0.28), transparent)" }} />
            <span className={cn("relative grid size-14 place-items-center rounded-full border-2 transition-colors duration-500", on ? "border-accent bg-accent text-black" : "border-white/15 bg-bg-2 text-muted")}>
              {on ? <UserRound className="size-6" /> : <EyeOff className="size-6" />}
            </span>
          </div>
          <p className="mt-6 max-w-sm text-center text-sm text-muted">Aquí verás el mapa cuando la sección esté lista.</p>
        </GlassPanel>
        <div className="space-y-4">
          <GlassPanel>
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-display text-[15px] font-semibold">Mostrar mi ubicación</p>
                <p className="mt-1 text-sm text-muted" aria-live="polite">
                  {on ? "Activada. Aparecerás cuando la sección esté lista." : "Desactivada. Nadie podrá verte."}
                </p>
              </div>
              <Switch checked={on} onCheckedChange={(v) => setSettings({ shareLocation: v })} aria-label="Mostrar mi ubicación" />
            </div>
            <p className="mt-4 border-t border-white/6 pt-4 text-xs text-muted">
              Por ahora solo guardamos tu elección. Todavía no pedimos tu ubicación, no la guardamos y nadie puede verla. Cuando la sección esté lista, tu dispositivo te pedirá permiso.
            </p>
          </GlassPanel>
          <GlassPanel>
            <PanelHeader title="Cómo va a funcionar" icon={<ShieldCheck />} />
            <ul className="space-y-4">
              {PROMISES.map((p) => (
                <li key={p.title} className="flex gap-3">
                  <p.icon className="mt-0.5 size-4 shrink-0 text-accent" />
                  <div>
                    <p className="text-sm font-medium">{p.title}</p>
                    <p className="text-sm text-muted">{p.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </GlassPanel>
        </div>
      </div>
    </div>
  );
}
