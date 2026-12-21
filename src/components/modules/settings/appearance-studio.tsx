"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Compass,
  Droplets,
  Gauge,
  ImageIcon,
  Palette,
  RotateCcw,
  Sparkles,
  SunMoon,
  Type,
} from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { DEFAULT_APPEARANCE, FONTS, MODES, THEMES, themeMode } from "@/lib/appearance";
import { MODE_WALLPAPER, wallpaperThumb } from "@/lib/wallpapers";
import type {
  AccentName,
  AppearanceSettings,
  CardStyle,
  FontName,
  PerfProfile,
  ThemeMode,
} from "@/types/domain";
import { useHydrated } from "@/lib/store/hooks";
import { Button } from "@/components/ui/button";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { Slider } from "@/components/ui/slider";
import { ACCENT_DOT } from "@/components/ui/badge";
import { WallpaperStudio } from "./wallpaper-studio";
import { ConfirmDialog, Field, Row } from "./appearance-ui";
import { cn } from "@/lib/utils";

/** Accent presets: named accents follow the mode (darker in Claro); the rest are fixed colors. */
const ACCENTS: {
  key: string;
  label: string;
  named?: AccentName;
  hex?: string;
}[] = [
  { key: "blue", label: "Azul eléctrico", named: "blue" },
  { key: "ice", label: "Azul hielo", hex: "#8ecbff" },
  { key: "violet", label: "Violeta", named: "violet" },
  { key: "emerald", label: "Verde", named: "emerald" },
  { key: "silver", label: "Plata", hex: "#c9d2de" },
  { key: "cyan", label: "Cian", named: "cyan" },
  { key: "orange", label: "Naranja", named: "orange" },
  { key: "rose", label: "Rosa", hex: "#ff5c8a" },
  { key: "gold", label: "Oro", hex: "#f6c046" },
  { key: "teal", label: "Turquesa", hex: "#2dd4bf" },
];

/** Fixed colors for the mode cards (each card must show its own mode, whatever mode is active). */
const MODE_PREVIEW: Record<
  ThemeMode,
  { bg: string; card: string; line: string; ink: string }
> = {
  dark: {
    bg: "rgb(5 8 15)",
    card: "rgb(16 22 38 / .62)",
    line: "rgb(255 255 255 / .14)",
    ink: "rgb(235 240 248)",
  },
  gray: {
    bg: "rgb(24 26 30)",
    card: "rgb(58 62 70 / .6)",
    line: "rgb(226 231 240 / .22)",
    ink: "rgb(238 240 244)",
  },
  light: {
    bg: "rgb(228 232 239)",
    card: "rgb(255 255 255 / .62)",
    line: "rgb(255 255 255 / .9)",
    ink: "rgb(15 23 42)",
  },
};

/** Text colors; null = the theme's own. */
const INKS: { label: string; hex: string | null }[] = [
  { label: "Del tema", hex: null },
  { label: "Blanco", hex: "#ffffff" },
  { label: "Crema", hex: "#ffe9c7" },
  { label: "Hielo", hex: "#cfe6ff" },
  { label: "Menta", hex: "#c5f5dc" },
  { label: "Rosa", hex: "#ffd3e0" },
  { label: "Lavanda", hex: "#ddd3ff" },
  { label: "Oro", hex: "#ffd978" },
];

const CARDS: { value: CardStyle; label: string }[] = [
  { value: "glass", label: "Cristal" },
  { value: "frosted", label: "Esmerilado" },
  { value: "solid", label: "Sólido" },
  { value: "outline", label: "Contorno" },
];

const PERF: { value: PerfProfile; label: string; desc: string }[] = [
  {
    value: "performance",
    label: "Rendimiento",
    desc: "Desenfoque mínimo, sin brillos ni grano. Para equipos modestos o batería baja.",
  },
  {
    value: "balanced",
    label: "Equilibrado",
    desc: "Recomendado. Cristal completo con desenfoque moderado; se aligera solo en equipos de gama baja.",
  },
  {
    value: "ultra",
    label: "Ultra",
    desc: "Máximo desenfoque y saturación del cristal. Para equipos potentes.",
  },
];

const pct = (v: number) => `${Math.round(v * 100)}%`;

function Section({
  id,
  letter,
  title,
  subtitle,
  icon,
  children,
  className,
  action,
}: {
  id: string;
  letter: string;
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}) {
  return (
    <GlassPanel
      level="premium"
      aria-labelledby={`${id}-title`}
      className={cn("min-w-0", className)}
    >
      <PanelHeader
        title={
          <span id={`${id}-title`}>
            {letter && <span className="mr-1.5 text-muted">{letter}.</span>}
            {title}
          </span>
        }
        subtitle={subtitle}
        icon={icon}
        action={action}
      />
      {children}
    </GlassPanel>
  );
}

/** Apariencia y Personalización: theme, wallpaper, Liquid Glass, motion, accent and performance. Every change applies at once and syncs. */
export function AppearanceStudio() {
  const hydrated = useHydrated();
  if (!hydrated) return <PageSkeleton />;
  return <Studio />;
}

function Studio() {
  const router = useRouter();
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const a = settings.appearance;
  const mode = themeMode(settings.theme);
  const set = (patch: Partial<AppearanceSettings>) =>
    setSettings({ appearance: { ...a, ...patch } });
  const [confirmReset, setConfirmReset] = useState(false);
  // Studio renders only after hydration, so the DOM flag can be read at once
  const [lowEnd] = useState(
    () => document.documentElement.dataset.lowend === "true",
  );

  const pickMode = (m: ThemeMode) => {
    if (m === mode) return;
    setSettings({ theme: MODES.find((x) => x.id === m)!.theme });
  };

  const accentOn = (c: (typeof ACCENTS)[number]) =>
    c.named
      ? !a.accentHex && settings.accent === c.named
      : a.accentHex?.toLowerCase() === c.hex;
  const presetHex = ACCENTS.some(
    (c) => c.hex && c.hex === a.accentHex?.toLowerCase(),
  );

  return (
    <div className="space-y-4 pb-4">
      <header className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <div className="min-w-0">
          <Link
            href="/app/settings"
            className="mb-1 inline-flex items-center gap-1 text-xs text-muted hover:text-fg"
          >
            <ArrowLeft className="size-3.5" /> Configuración
          </Link>
          <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
            Apariencia y Personalización
          </h1>
          <p className="text-sm text-muted">
            Los cambios se aplican al instante y se sincronizan con tu cuenta.
          </p>
        </div>
      </header>

      {/* A. Tema */}
      <Section
        id="ap-theme"
        letter="A"
        title="Tema"
        subtitle="Oscuro, Gris o Claro"
        icon={<SunMoon />}
      >
        <div
          className="grid gap-3 sm:grid-cols-3"
          role="radiogroup"
          aria-label="Tema"
        >
          {MODES.map((m) => {
            const on = mode === m.id;
            const c = MODE_PREVIEW[m.id];
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={on}
                data-testid={`mode-${m.id}`}
                onClick={() => pickMode(m.id)}
                className={cn(
                  "glass glass-subtle group overflow-hidden !rounded-2xl p-2 text-left",
                  on && "ring-2 ring-accent/60",
                )}
                data-selected={on}
              >
                <span
                  className="relative block aspect-[16/9] overflow-hidden rounded-xl"
                  style={{ background: c.bg }}
                  aria-hidden
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={wallpaperThumb(MODE_WALLPAPER[m.id])}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 size-full object-cover opacity-90"
                  />
                  <span
                    className="absolute top-[14%] bottom-[14%] left-[6%] w-[22%] rounded-lg border backdrop-blur-sm"
                    style={{ background: c.card, borderColor: c.line }}
                  />
                  <span
                    className="absolute top-[14%] right-[6%] left-[32%] h-[30%] rounded-lg border backdrop-blur-sm"
                    style={{ background: c.card, borderColor: c.line }}
                  >
                    <span
                      className="absolute top-[22%] left-[8%] h-[14%] w-[40%] rounded-full"
                      style={{ background: c.ink, opacity: 0.75 }}
                    />
                    <span className="absolute top-[52%] left-[8%] h-[12%] w-[24%] rounded-full bg-accent" />
                  </span>
                  <span
                    className="absolute right-[6%] bottom-[14%] left-[32%] h-[34%] rounded-lg border backdrop-blur-sm"
                    style={{ background: c.card, borderColor: c.line }}
                  />
                </span>
                <span className="flex items-center justify-between px-1 pt-2">
                  <span>
                    <span className="block text-sm font-medium">{m.label}</span>
                    <span className="block text-[11px] text-muted">
                      {m.hint}
                    </span>
                  </span>
                  {on && <Check className="size-4 shrink-0 text-accent" />}
                </span>
              </button>
            );
          })}
        </div>
        {mode === "dark" && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted">Tono:</span>
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={settings.theme === t.id}
                onClick={() => setSettings({ theme: t.id })}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition",
                  settings.theme === t.id
                    ? "border-accent/50 bg-accent/10 text-fg"
                    : "border-white/10 text-muted hover:text-fg",
                )}
              >
                <span
                  className="size-3 rounded-full border border-white/20"
                  style={{
                    background: `linear-gradient(135deg, rgb(${t.bg2}), rgb(${t.bg}))`,
                  }}
                  aria-hidden
                />
                {t.label}
              </button>
            ))}
          </div>
        )}
      </Section>

      {/* Texto y brillo */}
      <Section id="ap-text" letter="" title="Texto y brillo" subtitle="Color de letra, tipografía y claridad de la pantalla" icon={<Type />}>
        <div className="grid gap-5 lg:grid-cols-2">
          <Field label="Brillo de pantalla" hint={a.brightness ? `+${pct(a.brightness)}` : "Normal"}>
            <Slider value={a.brightness} min={0} max={1} step={0.05} onChange={(v) => set({ brightness: v })} label="Brillo de pantalla" valueText={pct(a.brightness)} />
            <p className="mt-2 text-xs text-muted">
              {mode === "light" ? "En modo Claro solo quita el velo que cubre tu fondo." : "Súbelo si todo se ve muy oscuro: aclara las tarjetas y quita el velo que cubre tu fondo."}
            </p>
          </Field>
          <Field label="Tamaño del texto" hint={`${a.fontSize}px`}>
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
          </Field>
          <Field label="Color del texto">
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Color del texto">
              {INKS.map((c) => {
                const on = (a.textHex?.toLowerCase() ?? null) === c.hex;
                return (
                  <button
                    key={c.label}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => set({ textHex: c.hex })}
                    className={cn("flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs transition", on ? "border-accent/60 bg-accent/10 text-fg" : "border-white/10 text-muted hover:text-fg")}
                  >
                    <span
                      className="size-5 rounded-full ring-1 ring-white/20"
                      style={{ background: c.hex ?? (mode === "light" ? "rgb(15 23 42)" : "linear-gradient(135deg, rgb(235 240 248) 50%, rgb(139 152 176) 50%)") }}
                      aria-hidden
                    />
                    {c.label}
                  </button>
                );
              })}
              <label className={cn("flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs", a.textHex && !INKS.some((c) => c.hex === a.textHex?.toLowerCase()) ? "border-accent/60 text-fg" : "border-white/10 text-muted")}>
                <input type="color" value={a.textHex ?? "#ebf0f8"} onChange={(e) => set({ textHex: e.target.value })} className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0" aria-label="Color de texto personalizado" />
                Personalizado
              </label>
            </div>
            <p className="mt-2 text-xs text-muted">Si un color no se lee bien sobre el tema, se ajusta solo lo necesario.</p>
          </Field>
          <Field label="Tipografía">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Tipografía">
              {FONTS.map((f) => {
                const on = a.font === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    data-testid={`font-${f.id}`}
                    onClick={() => set({ font: f.id as FontName })}
                    className={cn("min-w-0 rounded-xl border px-3 py-2 text-left transition", on ? "border-accent/60 bg-accent/10" : "border-white/10 hover:border-white/20")}
                    style={{ fontFamily: f.css }}
                  >
                    <span className="block text-lg leading-tight font-semibold">Aa 123</span>
                    <span className="block truncate text-[11px] text-muted">{f.label}</span>
                  </button>
                );
              })}
            </div>
          </Field>
        </div>
      </Section>

      {/* B. Wallpaper */}
      <Section
        id="ap-wallpaper"
        letter="B"
        title="Fondo de pantalla"
        subtitle="Galería, tu propia imagen y ajustes"
        icon={<ImageIcon />}
      >
        <WallpaperStudio />
        <div className="mt-4 grid gap-x-6 border-t border-white/6 pt-3 sm:grid-cols-2">
          <Row title="Cuadrícula" desc="Retícula sutil sobre el fondo">
            <Switch
              checked={a.grid}
              onCheckedChange={(v) => set({ grid: v })}
              aria-label="Mostrar cuadrícula"
            />
          </Row>
          <Row title="Grano" desc="Textura fina de película">
            <Switch
              checked={a.noise}
              onCheckedChange={(v) => set({ noise: v })}
              aria-label="Mostrar grano"
            />
          </Row>
        </div>
      </Section>

      <div className="grid gap-4 xl:grid-cols-2">
        {/* C. Liquid Glass */}
        <Section
          id="ap-glass"
          letter="C"
          title="Liquid Glass"
          subtitle="Material de tarjetas, menús y paneles"
          icon={<Droplets />}
        >
          <div
            className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4"
            aria-hidden
          >
            {[
              ["glass glass-subtle", "Sutil"],
              ["glass", "Estándar"],
              ["glass glass-premium", "Premium"],
              ["glass glass-floating", "Flotante"],
            ].map(([cls, label]) => (
              <div
                key={label}
                className={cn(cls, "!rounded-xl px-3 py-2.5 text-xs")}
              >
                <span className="font-medium">{label}</span>
              </div>
            ))}
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Desenfoque" hint={`${a.cardBlur}px`}>
              <Slider
                value={a.cardBlur}
                min={0}
                max={40}
                step={2}
                onChange={(v) => set({ cardBlur: v })}
                label="Desenfoque del cristal"
                valueText={`${a.cardBlur}px`}
              />
            </Field>
            <Field label="Transparencia" hint={pct(1 - a.cardOpacity)}>
              <Slider
                value={Math.round((1 - a.cardOpacity) * 100) / 100}
                min={0}
                max={0.8}
                step={0.05}
                onChange={(v) =>
                  set({ cardOpacity: Math.round((1 - v) * 100) / 100 })
                }
                label="Transparencia del cristal"
                valueText={pct(1 - a.cardOpacity)}
              />
            </Field>
            <Field label="Reflejos" hint={pct(a.reflections)}>
              <Slider
                value={a.reflections}
                min={0}
                max={1.5}
                step={0.05}
                onChange={(v) => set({ reflections: v })}
                label="Reflejos del cristal"
                valueText={pct(a.reflections)}
              />
            </Field>
            <Field label="Sombras" hint={pct(a.shadows)}>
              <Slider
                value={a.shadows}
                min={0}
                max={1.5}
                step={0.05}
                onChange={(v) => set({ shadows: v })}
                label="Sombras"
                valueText={pct(a.shadows)}
              />
            </Field>
            <Field label="Iluminación" hint={pct(a.lighting)}>
              <Slider
                value={a.lighting}
                min={0}
                max={1.7}
                step={0.05}
                onChange={(v) =>
                  set({
                    lighting: v,
                    glow: v === 0 ? "off" : v > 1.3 ? "strong" : "soft",
                  })
                }
                label="Iluminación de los bordes"
                valueText={pct(a.lighting)}
              />
            </Field>
            <Field label="Esquinas" hint={`${Math.round(a.radius * 16)}px`}>
              <Slider
                value={a.radius}
                min={0.25}
                max={2}
                step={0.125}
                onChange={(v) => set({ radius: v })}
                label="Redondeo de las esquinas"
                valueText={`${Math.round(a.radius * 16)}px`}
              />
            </Field>
            <Field label="Estilo de tarjeta">
              <Segmented<CardStyle>
                size="sm"
                value={a.card}
                onChange={(v) => set({ card: v })}
                options={CARDS}
                className="flex w-full flex-wrap"
              />
            </Field>
          </div>
        </Section>

        {/* D. Animaciones */}
        <Section
          id="ap-motion"
          letter="D"
          title="Animaciones"
          subtitle="Movimiento suave, sin exageraciones"
          icon={<Sparkles />}
        >
          <div className="divide-y divide-white/5">
            <Row
              title="Animaciones"
              desc="Apagadas: todo cambia sin movimiento. También se respeta “reducir movimiento” del sistema."
            >
              <Switch
                checked={a.animations && !settings.reduceMotion}
                onCheckedChange={(v) =>
                  setSettings({
                    reduceMotion: false,
                    appearance: { ...a, animations: v },
                  })
                }
                aria-label="Animaciones"
              />
            </Row>
            <div
              className={cn(
                "py-2.5",
                (!a.animations || settings.reduceMotion) &&
                  "pointer-events-none opacity-45",
              )}
            >
              <Field label="Intensidad" hint={pct(a.animIntensity)}>
                <Slider
                  value={a.animIntensity}
                  min={0.3}
                  max={1.5}
                  step={0.05}
                  onChange={(v) => set({ animIntensity: v })}
                  label="Intensidad de las animaciones"
                  valueText={pct(a.animIntensity)}
                />
              </Field>
            </div>
            <Row
              title="Transiciones de página"
              desc="Entrada suave al cambiar de sección"
            >
              <Switch
                checked={a.pageTransitions}
                onCheckedChange={(v) => set({ pageTransitions: v })}
                aria-label="Transiciones de página"
              />
            </Row>
            <Row
              title="Efectos al pasar el cursor"
              desc="Las tarjetas se elevan y su borde se ilumina"
            >
              <Switch
                checked={a.hoverEffects}
                onCheckedChange={(v) => set({ hoverEffects: v })}
                aria-label="Efectos al pasar el cursor"
              />
            </Row>
            <Row
              title="Reflejo del cursor"
              desc="Un brillo sigue al ratón sobre el cristal (solo ratón o trackpad)"
            >
              <Switch
                checked={a.cursorEffects}
                onCheckedChange={(v) => set({ cursorEffects: v })}
                aria-label="Reflejo del cursor"
              />
            </Row>
            <Row
              title="Tour de bienvenida"
              desc="Recorrido guiado por las secciones principales"
            >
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
          </div>
        </Section>

        {/* E. Acento */}
        <Section
          id="ap-accent"
          letter="E"
          title="Color de acento"
          subtitle="Botones, enlaces, selección y brillos"
          icon={<Palette />}
        >
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label="Color de acento"
          >
            {ACCENTS.map((c) => {
              const on = accentOn(c);
              return (
                <button
                  key={c.key}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-testid={`accent-${c.key}`}
                  onClick={() =>
                    c.named
                      ? setSettings({
                          accent: c.named,
                          appearance: {
                            ...a,
                            accentHex: null,
                            accent2Hex: null,
                          },
                        })
                      : set({ accentHex: c.hex! })
                  }
                  className={cn(
                    "flex items-center gap-2 rounded-full border py-1 pr-3 pl-1 text-xs transition",
                    on
                      ? "border-accent/60 bg-accent/10 text-fg"
                      : "border-white/10 text-muted hover:border-white/20 hover:text-fg",
                  )}
                >
                  <span
                    className={cn(
                      "size-5 rounded-full ring-1 ring-white/20",
                      c.named && ACCENT_DOT[c.named],
                    )}
                    style={c.hex ? { background: c.hex } : undefined}
                    aria-hidden
                  />
                  {c.label}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-muted">
            <label
              className={cn(
                "flex items-center gap-2 rounded-full border py-1 pr-3 pl-1",
                a.accentHex && !presetHex
                  ? "border-accent/60 text-fg"
                  : "border-white/10",
              )}
            >
              <input
                type="color"
                value={a.accentHex ?? "#4892ff"}
                onChange={(e) => set({ accentHex: e.target.value })}
                className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                aria-label="Color de acento personalizado"
              />
              Personalizado
            </label>
            <label className="flex items-center gap-2">
              <input
                type="color"
                value={a.accent2Hex ?? "#38d6ff"}
                onChange={(e) => set({ accent2Hex: e.target.value })}
                className="size-6 cursor-pointer rounded-full border-0 bg-transparent p-0"
                aria-label="Color secundario"
              />
              Secundario
            </label>
            {a.accent2Hex && (
              <button
                type="button"
                onClick={() => set({ accent2Hex: null })}
                className="underline-offset-2 hover:text-fg hover:underline"
              >
                Secundario automático
              </button>
            )}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2" aria-hidden>
            <Button size="sm">Principal</Button>
            <Button size="sm" variant="outline">
              Secundario
            </Button>
            <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs text-accent">
              Etiqueta
            </span>
            <span className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
              <span className="block h-full w-2/3 rounded-full bg-accent" />
            </span>
          </div>
        </Section>

        {/* Rendimiento */}
        <Section
          id="ap-perf"
          letter=""
          title="Rendimiento"
          subtitle="Cuánto efecto de cristal dibuja el dispositivo"
          icon={<Gauge />}
        >
          <Segmented<PerfProfile>
            value={a.perfProfile}
            onChange={(v) => set({ perfProfile: v })}
            options={PERF.map((p) => ({ value: p.value, label: p.label }))}
            className="flex w-full"
          />
          <p className="mt-3 text-xs text-muted" data-testid="perf-desc">
            {PERF.find((p) => p.value === a.perfProfile)?.desc}
          </p>
          {lowEnd && a.perfProfile === "balanced" && (
            <p className="mt-2 text-xs text-muted">
              Este dispositivo parece modesto: el desenfoque se reduce
              automáticamente.
            </p>
          )}
          <p className="mt-2 text-xs text-muted">
            En móviles el desenfoque y las sombras siempre se aligeran.
          </p>
        </Section>
      </div>

      {/* F. Restaurar */}
      <Section
        id="ap-reset"
        letter="F"
        title="Restaurar"
        subtitle="Vuelve al aspecto original de Penguin Companion"
        icon={<RotateCcw />}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted">
            Tema Oscuro, acento azul, fondo predeterminado y cristal estándar.
            Tu foto no se borra.
          </p>
          <Button
            variant="danger"
            onClick={() => setConfirmReset(true)}
            data-testid="appearance-reset"
          >
            <RotateCcw /> Restaurar todos los ajustes visuales
          </Button>
        </div>
      </Section>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="¿Restaurar los ajustes visuales?"
        description="Se vuelve al tema, fondo, acento, cristal y animaciones predeterminados."
        confirmLabel="Restaurar"
        danger
        onConfirm={() => {
          setSettings({
            theme: "carbon",
            accent: "blue",
            reduceMotion: false,
            appearance: DEFAULT_APPEARANCE,
          });
          toast.success("Ajustes visuales restaurados");
        }}
      />
    </div>
  );
}
