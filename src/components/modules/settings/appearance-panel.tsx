"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Compass, ImagePlus, Palette, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { DEFAULT_APPEARANCE, THEMES } from "@/lib/appearance";
import { clearBackgroundPhoto, saveBackgroundPhoto, useBackgroundPhoto } from "@/lib/appearance-photo";
import type { AccentName, AppearanceSettings, BackgroundStyle, CardStyle } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { GlassPanel, PanelHeader } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import { ACCENT_DOT } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const NAMED: { id: AccentName; label: string }[] = [
  { id: "blue", label: "Azul" },
  { id: "emerald", label: "Esmeralda" },
  { id: "cyan", label: "Cian" },
  { id: "violet", label: "Violeta" },
  { id: "orange", label: "Naranja" },
];

const EXTRA: { hex: string; label: string }[] = [
  { hex: "#ff5c8a", label: "Rosa" },
  { hex: "#f6c046", label: "Oro" },
  { hex: "#a3e635", label: "Lima" },
  { hex: "#2dd4bf", label: "Turquesa" },
  { hex: "#ff6b4a", label: "Coral" },
  { hex: "#e2e8f0", label: "Plata" },
];

/** Small CSS previews of each background (no data, decoration only). */
const BACKGROUNDS: { id: BackgroundStyle; label: string; preview: string }[] = [
  {
    id: "ambient",
    label: "Ambiente",
    preview: "radial-gradient(80% 70% at 90% 0%, rgb(var(--accent) / .35), transparent 70%), rgb(var(--bg))",
  },
  {
    id: "aurora",
    label: "Aurora",
    preview:
      "radial-gradient(90% 45% at 25% 0%, rgb(var(--accent) / .55), transparent 70%), radial-gradient(80% 40% at 80% 10%, rgb(var(--accent-2) / .45), transparent 70%), rgb(var(--bg))",
  },
  {
    id: "mesh",
    label: "Malla",
    preview:
      "radial-gradient(60% 60% at 0% 0%, rgb(var(--accent) / .45), transparent 70%), radial-gradient(60% 60% at 100% 100%, rgb(var(--violet) / .4), transparent 70%), radial-gradient(50% 50% at 100% 0%, rgb(var(--accent-2) / .35), transparent 70%), rgb(var(--bg))",
  },
  {
    id: "nebula",
    label: "Nebulosa",
    preview:
      "radial-gradient(1.5px 1.5px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 60%, #fff, transparent), radial-gradient(1px 1px at 45% 80%, #fff, transparent), radial-gradient(70% 60% at 70% 30%, rgb(var(--accent) / .4), transparent 70%), radial-gradient(60% 50% at 25% 75%, rgb(var(--violet) / .35), transparent 70%), rgb(var(--bg))",
  },
  { id: "solid", label: "Liso", preview: "rgb(var(--bg))" },
  { id: "photo", label: "Tu foto", preview: "" },
];

const CARDS: { value: CardStyle; label: string }[] = [
  { value: "glass", label: "Cristal" },
  { value: "frosted", label: "Esmerilado" },
  { value: "solid", label: "Sólido" },
  { value: "outline", label: "Contorno" },
];

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-2">
      <p className="text-[13px] font-medium">{children}</p>
      {hint && <p className="text-[11px] text-muted tabular-nums">{hint}</p>}
    </div>
  );
}

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <p className="text-sm">{title}</p>
        {desc && <p className="text-xs text-muted">{desc}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function AppearancePanel() {
  const router = useRouter();
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const a = settings.appearance;
  const set = (patch: Partial<AppearanceSettings>) => setSettings({ appearance: { ...a, ...patch } });
  const photo = useBackgroundPhoto();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      await saveBackgroundPhoto(file);
      set({ background: "photo" });
      toast.success("Fondo actualizado", { description: "La foto se guarda solo en este dispositivo." });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo usar la imagen");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <GlassPanel className="min-w-0 xl:col-span-2">
      <PanelHeader
        title="Apariencia"
        subtitle="Se aplica al instante y se sincroniza con tu cuenta"
        icon={<Palette />}
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setSettings({ theme: "carbon", accent: "blue", appearance: DEFAULT_APPEARANCE });
              toast.success("Apariencia restablecida");
            }}
          >
            <RotateCcw /> Restablecer
          </Button>
        }
      />
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
        {/* ------------------------------ left column ------------------------------ */}
        <div className="space-y-6">
          <section>
            <Label>Tema</Label>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3">
              {THEMES.map((t) => {
                const on = settings.theme === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSettings({ theme: t.id })}
                    aria-pressed={on}
                    className={cn(
                      "group relative flex flex-col items-start gap-1.5 rounded-xl border p-2 text-left text-xs transition",
                      on ? "border-accent/60 ring-1 ring-accent/40" : "border-white/8 hover:border-white/20",
                    )}
                  >
                    <span
                      className="h-9 w-full rounded-lg border border-white/8"
                      style={{ background: `linear-gradient(135deg, rgb(${t.bg2}), rgb(${t.bg}))` }}
                      aria-hidden
                    />
                    <span className="flex w-full items-center justify-between">
                      {t.label}
                      {on && <Check className="size-3.5 text-accent" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <Label hint={a.accentHex ?? undefined}>Color de acento</Label>
            <div className="flex flex-wrap items-center gap-2.5">
              {NAMED.map((c) => {
                const on = !a.accentHex && settings.accent === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSettings({ accent: c.id, appearance: { ...a, accentHex: null, accent2Hex: null } });
                    }}
                    aria-pressed={on}
                    aria-label={c.label}
                    title={c.label}
                    className={cn(
                      "size-7 rounded-full ring-offset-2 ring-offset-bg-2 transition",
                      ACCENT_DOT[c.id],
                      on ? "scale-110 ring-2 ring-white/80" : "opacity-70 hover:opacity-100",
                    )}
                  />
                );
              })}
              <span className="mx-1 h-6 w-px bg-white/10" aria-hidden />
              {EXTRA.map((c) => {
                const on = a.accentHex?.toLowerCase() === c.hex;
                return (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => set({ accentHex: c.hex })}
                    aria-pressed={on}
                    aria-label={c.label}
                    title={c.label}
                    style={{ background: c.hex }}
                    className={cn("size-7 rounded-full ring-offset-2 ring-offset-bg-2 transition", on ? "scale-110 ring-2 ring-white/80" : "opacity-70 hover:opacity-100")}
                  />
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted">
              <label className="flex items-center gap-2">
                <input
                  type="color"
                  value={a.accentHex ?? "#4892ff"}
                  onChange={(e) => set({ accentHex: e.target.value })}
                  className="size-8 cursor-pointer rounded-lg border border-white/10 bg-transparent p-0.5"
                  aria-label="Color de acento personalizado"
                />
                Personalizado
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="color"
                  value={a.accent2Hex ?? "#38d6ff"}
                  onChange={(e) => set({ accent2Hex: e.target.value })}
                  className="size-8 cursor-pointer rounded-lg border border-white/10 bg-transparent p-0.5"
                  aria-label="Color secundario"
                />
                Secundario
              </label>
              {a.accent2Hex && (
                <button type="button" onClick={() => set({ accent2Hex: null })} className="underline-offset-2 hover:text-fg hover:underline">
                  Secundario automático
                </button>
              )}
            </div>
          </section>

          <section>
            <Label hint={`${a.fontSize}px`}>Tamaño del texto</Label>
            <Segmented<string>
              size="sm"
              value={String(a.fontSize)}
              onChange={(v) => set({ fontSize: Number(v) as AppearanceSettings["fontSize"] })}
              options={[
                { value: "14", label: "XS" },
                { value: "15", label: "S" },
                { value: "16", label: "M" },
                { value: "17", label: "L" },
                { value: "18", label: "XL" },
              ]}
            />
          </section>

          <section className="divide-y divide-white/5">
            <Row title="Reducir animaciones" desc="También se respeta la preferencia del sistema">
              <Switch checked={settings.reduceMotion} onCheckedChange={(v) => setSettings({ reduceMotion: v })} aria-label="Reducir animaciones" />
            </Row>
            <Row title="Tour de bienvenida" desc="Recorrido guiado por las secciones principales">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSettings({ tourDone: false });
                  router.push("/app");
                }}
              >
                <Compass /> Ver de nuevo
              </Button>
            </Row>
          </section>
        </div>

        {/* ------------------------------ right column ----------------------------- */}
        <div className="space-y-6">
          <section>
            <Label>Fondo</Label>
            <div className="grid grid-cols-3 gap-2">
              {BACKGROUNDS.map((b) => {
                const on = a.background === b.id;
                const isPhoto = b.id === "photo";
                return (
                  <button
                    key={b.id}
                    type="button"
                    disabled={busy}
                    onClick={() => (isPhoto && !photo ? fileRef.current?.click() : set({ background: b.id }))}
                    aria-pressed={on}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-xl border p-2 text-left text-xs transition",
                      on ? "border-accent/60 ring-1 ring-accent/40" : "border-white/8 hover:border-white/20",
                    )}
                  >
                    <span
                      className="grid h-12 w-full place-items-center overflow-hidden rounded-lg border border-white/8 text-muted"
                      style={isPhoto ? (photo ? { background: `center / cover url("${photo}")` } : undefined) : { background: b.preview }}
                      aria-hidden
                    >
                      {isPhoto && !photo && <ImagePlus className="size-4" />}
                    </span>
                    <span className="flex items-center justify-between">
                      {b.label}
                      {on && <Check className="size-3.5 text-accent" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onPhoto(e.target.files?.[0])} />
            {photo && (
              <div className="mt-3 space-y-2">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="glass" disabled={busy} onClick={() => fileRef.current?.click()}>
                    <ImagePlus /> Cambiar foto
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      clearBackgroundPhoto();
                      if (a.background === "photo") set({ background: "ambient" });
                    }}
                  >
                    <Trash2 /> Quitar foto
                  </Button>
                </div>
                {a.background === "photo" && (
                  <div>
                    <Label hint={`${Math.round(a.photoDim * 100)}%`}>Oscurecer foto</Label>
                    <Slider value={a.photoDim} min={0} max={0.9} step={0.05} onChange={(v) => set({ photoDim: v })} label="Oscurecer foto" valueText={`${Math.round(a.photoDim * 100)}%`} />
                  </div>
                )}
              </div>
            )}
            <p className="mt-2 text-[11px] text-muted">Tu foto se guarda solo en este dispositivo y no se sube a la nube.</p>
            <div className="mt-2 divide-y divide-white/5">
              <Row title="Cuadrícula">
                <Switch checked={a.grid} onCheckedChange={(v) => set({ grid: v })} aria-label="Mostrar cuadrícula" />
              </Row>
              <Row title="Grano">
                <Switch checked={a.noise} onCheckedChange={(v) => set({ noise: v })} aria-label="Mostrar grano" />
              </Row>
            </div>
          </section>

          <section className="space-y-4">
            <div>
              <Label>Tarjetas</Label>
              <Segmented<CardStyle> size="sm" value={a.card} onChange={(v) => set({ card: v })} options={CARDS} className="flex w-full" />
            </div>
            {a.card !== "solid" && (
              <>
                <div>
                  <Label hint={`${Math.round(a.cardOpacity * 100)}%`}>Opacidad</Label>
                  <Slider value={a.cardOpacity} min={0.2} max={1} step={0.05} onChange={(v) => set({ cardOpacity: v })} label="Opacidad de las tarjetas" valueText={`${Math.round(a.cardOpacity * 100)}%`} />
                </div>
                <div>
                  <Label hint={`${a.cardBlur}px`}>Desenfoque</Label>
                  <Slider value={a.cardBlur} min={0} max={40} step={2} onChange={(v) => set({ cardBlur: v })} label="Desenfoque de las tarjetas" valueText={`${a.cardBlur}px`} />
                </div>
              </>
            )}
            <div>
              <Label hint={`${Math.round(a.radius * 16)}px`}>Esquinas</Label>
              <Slider value={a.radius} min={0.25} max={2} step={0.125} onChange={(v) => set({ radius: v })} label="Redondeo de las esquinas" valueText={`${Math.round(a.radius * 16)}px`} />
            </div>
            <div>
              <Label>Brillo del acento</Label>
              <Segmented<AppearanceSettings["glow"]>
                size="sm"
                value={a.glow}
                onChange={(v) => set({ glow: v })}
                options={[
                  { value: "off", label: "Apagado" },
                  { value: "soft", label: "Suave" },
                  { value: "strong", label: "Intenso" },
                ]}
              />
            </div>
          </section>
        </div>
      </div>
    </GlassPanel>
  );
}
