"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ImagePlus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { DEFAULT_APPEARANCE, themeMode } from "@/lib/appearance";
import {
  WALLPAPERS,
  WALLPAPER_CATEGORIES,
  findWallpaper,
  resolveWallpaperId,
  wallpaperSrc,
  wallpaperThumb,
  type WallpaperCategory,
} from "@/lib/wallpapers";
import {
  ACCEPTED_TYPES,
  deleteUserWallpaper,
  deleteWallpaperFromCloud,
  prepareWallpaper,
  saveUserWallpaper,
  uploadWallpaperToCloud,
  useUserWallpaper,
  type PreparedWallpaper,
} from "@/lib/wallpaper-store";
import { getSupabase } from "@/lib/supabase/client";
import type { AppearanceSettings, BackgroundStyle } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { ConfirmDialog, Field, Row } from "./appearance-ui";
import { cn } from "@/lib/utils";

type Draft = Pick<
  AppearanceSettings,
  | "background"
  | "wallpaperId"
  | "wallpaperOn"
  | "wpBlur"
  | "photoDim"
  | "wpIntensity"
  | "wpPosX"
  | "wpPosY"
  | "wpScale"
  | "wpFit"
>;
const DRAFT_KEYS: (keyof Draft)[] = [
  "background",
  "wallpaperId",
  "wallpaperOn",
  "wpBlur",
  "photoDim",
  "wpIntensity",
  "wpPosX",
  "wpPosY",
  "wpScale",
  "wpFit",
];
const pick = (a: AppearanceSettings): Draft =>
  Object.fromEntries(DRAFT_KEYS.map((k) => [k, a[k]])) as Draft;
const same = (x: Draft, y: Draft) => DRAFT_KEYS.every((k) => x[k] === y[k]);
const DEFAULT_DRAFT = pick(DEFAULT_APPEARANCE);

/** CSS-only backgrounds (no image). */
const EFFECTS: { id: BackgroundStyle; label: string; preview: string }[] = [
  {
    id: "ambient",
    label: "Ambiente",
    preview:
      "radial-gradient(80% 70% at 90% 0%, rgb(var(--accent) / .35), transparent 70%), rgb(var(--bg))",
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
      "radial-gradient(1.5px 1.5px at 20% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 70% 60%, #fff, transparent), radial-gradient(70% 60% at 70% 30%, rgb(var(--accent) / .4), transparent 70%), radial-gradient(60% 50% at 25% 75%, rgb(var(--violet) / .35), transparent 70%), rgb(var(--bg))",
  },
  { id: "solid", label: "Liso", preview: "rgb(var(--bg))" },
];

type Tab = "all" | WallpaperCategory | "effects";

const ERRORS = {
  type: "Formato no admitido. Usa JPG, PNG o WebP.",
  size: "La imagen supera 30 MB.",
  decode: "No se pudo leer la imagen.",
} as const;

/** WallpaperManager UI: gallery, upload, adjustments and a live preview; nothing changes until "Aplicar". */
export function WallpaperStudio() {
  const theme = useAppStore((s) => s.settings.theme);
  const a = useAppStore((s) => s.settings.appearance);
  const setSettings = useAppStore((s) => s.setSettings);
  const mode = themeMode(theme);
  const photo = useUserWallpaper();
  const [draft, setDraft] = useState<Draft>(() => pick(a));
  const [pending, setPending] = useState<PreparedWallpaper | null>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [drag, setDrag] = useState(false);
  const [cloudOk, setCloudOk] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const saved = pick(a);
  const dirty = !same(draft, saved) || !!pending;
  const savedKey = JSON.stringify(saved);
  // follow changes made elsewhere (another device, Restaurar) while nothing is being edited
  const [prevKey, setPrevKey] = useState(savedKey);
  if (savedKey !== prevKey) {
    setPrevKey(savedKey);
    if (!pending && same(draft, JSON.parse(prevKey) as Draft)) setDraft(saved);
  }

  useEffect(() => {
    let alive = true;
    const sb = getSupabase();
    if (sb)
      sb.auth
        .getUser()
        .then(({ data }) => alive && setCloudOk(!!data.user))
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(
    () => () => void (pending && URL.revokeObjectURL(pending.previewUrl)),
    [pending],
  );

  const upd = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const photoUrl = pending?.previewUrl ?? photo.url;
  const hasPhoto = !!photoUrl;

  const previewUrl = useMemo(() => {
    if (!draft.wallpaperOn) return null;
    if (draft.background === "photo") return photoUrl;
    if (draft.background === "wallpaper")
      return wallpaperSrc(resolveWallpaperId(draft.wallpaperId, mode));
    return null;
  }, [draft.wallpaperOn, draft.background, draft.wallpaperId, photoUrl, mode]);

  const currentName = (d: Draft) =>
    d.background === "photo"
      ? "Tu foto"
      : d.background === "wallpaper"
        ? d.wallpaperId === "auto"
          ? `Automático · ${findWallpaper(resolveWallpaperId("auto", mode))?.name}`
          : (findWallpaper(d.wallpaperId)?.name ?? "Galería")
        : (EFFECTS.find((e) => e.id === d.background)?.label ?? "Efecto");

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const r = await prepareWallpaper(file);
      if (!r.ok) {
        toast.error(ERRORS[r.error]);
        return;
      }
      setPending(r.value);
      upd({ background: "photo", wallpaperOn: true });
      toast.message("Vista previa lista", {
        description:
          "Pulsa Aplicar para usarla. Se guarda solo en este dispositivo.",
      });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const apply = async () => {
    setBusy(true);
    try {
      if (pending) {
        await saveUserWallpaper(pending);
        setPending(null);
        if (a.wallpaperCloud) {
          const r = await uploadWallpaperToCloud();
          if (!r.ok)
            toast.error(
              "La foto se aplicó, pero no se pudo actualizar la copia de tu cuenta.",
            );
        }
      }
      setSettings({ appearance: { ...a, ...draft } });
      toast.success("Fondo aplicado");
    } catch {
      toast.error("No se pudo guardar la imagen en este dispositivo.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    setPending(null);
    setDraft(saved);
  };

  const restore = () => {
    setPending(null);
    setDraft(DEFAULT_DRAFT);
    setSettings({ appearance: { ...a, ...DEFAULT_DRAFT } });
    toast.success("Fondo predeterminado restaurado");
  };

  const removePhoto = async () => {
    setPending(null);
    await deleteUserWallpaper();
    if (a.wallpaperCloud) await deleteWallpaperFromCloud();
    const bg = a.background === "photo" ? "wallpaper" : a.background;
    setSettings({
      appearance: { ...a, background: bg, wallpaperCloud: false },
    });
    setDraft((d) => ({
      ...d,
      background: d.background === "photo" ? "wallpaper" : d.background,
    }));
    toast.success("Foto eliminada");
  };

  const toggleCloud = async (on: boolean) => {
    setBusy(true);
    try {
      if (on) {
        const r = await uploadWallpaperToCloud();
        if (!r.ok) {
          toast.error(
            r.reason === "no-photo"
              ? "Primero aplica una foto propia."
              : r.reason === "no-account"
                ? "Inicia sesión para guardarla en tu cuenta."
                : "No se pudo subir. Revisa que la migración 0006 esté aplicada en Supabase.",
          );
          return;
        }
        setSettings({ appearance: { ...a, wallpaperCloud: true } });
        toast.success("Foto guardada en tu cuenta", {
          description: "Tus otros dispositivos la descargarán.",
        });
      } else {
        await deleteWallpaperFromCloud();
        setSettings({ appearance: { ...a, wallpaperCloud: false } });
        toast.success("Copia de tu cuenta eliminada", {
          description: "La foto sigue en este dispositivo.",
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const tiles =
    tab === "all"
      ? WALLPAPERS
      : tab === "effects"
        ? []
        : WALLPAPERS.filter((w) => w.category === tab);
  const sel = (bg: BackgroundStyle, id?: string) =>
    draft.background === bg && (id == null || draft.wallpaperId === id);
  const previewBlur = draft.wpBlur * 0.4;

  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      {/* ------------------------------ preview + actions ------------------------------ */}
      <div className="min-w-0 space-y-3">
        <div
          className={cn(
            "relative aspect-[16/10] overflow-hidden rounded-2xl border border-white/10 bg-bg transition",
            drag && "ring-2 ring-accent",
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void onFile(e.dataTransfer.files?.[0]);
          }}
          data-testid="wallpaper-preview"
          data-preview={previewUrl ?? draft.background}
        >
          {previewUrl ? (
            <>
              <div
                className="absolute bg-no-repeat"
                style={{
                  inset: -previewBlur * 2,
                  backgroundImage: `url("${previewUrl}")`,
                  backgroundSize: draft.wpFit,
                  backgroundPosition: `${draft.wpPosX}% ${draft.wpPosY}%`,
                  transform: `scale(${draft.wpScale})`,
                  transformOrigin: `${draft.wpPosX}% ${draft.wpPosY}%`,
                  filter: previewBlur ? `blur(${previewBlur}px)` : undefined,
                  opacity: draft.wpIntensity,
                }}
              />
              <div
                className="absolute inset-0"
                style={{ background: `rgb(var(--bg) / ${draft.photoDim})` }}
              />
            </>
          ) : (
            <div
              className="absolute inset-0"
              style={{
                background:
                  EFFECTS.find((e) => e.id === draft.background)?.preview ??
                  EFFECTS[0].preview,
              }}
            />
          )}
          {/* miniature of the app in Liquid Glass, to judge legibility */}
          <div className="absolute inset-[6%] flex gap-[3%]" aria-hidden>
            <div className="glass glass-premium !rounded-xl w-[20%]">
              <div className="space-y-1.5 p-2">
                <div className="h-2 w-3/4 rounded-full bg-accent/70" />
                {[0, 1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-1.5 rounded-full bg-white/15"
                    style={{ width: `${80 - i * 8}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="grid flex-1 grid-cols-3 grid-rows-[auto_1fr] gap-[4%]">
              {[0, 1, 2].map((i) => (
                <div key={i} className="glass !rounded-xl p-2">
                  <div className="h-1.5 w-1/2 rounded-full bg-white/25" />
                  <div className="mt-2 font-display text-[clamp(10px,1.6vw,18px)] font-semibold text-fg">
                    {["72%", "4/6", "12"][i]}
                  </div>
                </div>
              ))}
              <div className="glass col-span-3 !rounded-xl p-2">
                <div className="h-1.5 w-1/4 rounded-full bg-white/25" />
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-11/12 rounded-full bg-white/12" />
                  <div className="h-1.5 w-3/4 rounded-full bg-white/12" />
                </div>
              </div>
            </div>
          </div>
          {drag && (
            <div className="absolute inset-0 grid place-items-center bg-black/40 text-sm font-medium text-snow">
              Suelta la imagen aquí
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 truncate text-xs text-muted">
            {dirty ? "Vista previa: " : "Actual: "}
            <span className="text-fg" data-testid="wallpaper-current">
              {currentName(draft)}
            </span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={cancel}
              disabled={!dirty || busy}
            >
              <X /> Cancelar
            </Button>
            <Button
              size="sm"
              onClick={() => void apply()}
              disabled={!dirty || busy}
              data-testid="wallpaper-apply"
            >
              <Check /> Aplicar
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="glass"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            <Upload /> Subir imagen
          </Button>
          {photo.url && (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 /> Eliminar mi foto
            </Button>
          )}
          <Button size="sm" variant="ghost" disabled={busy} onClick={restore}>
            <RotateCcw /> Restaurar predeterminado
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPTED_TYPES.join(",") + ",.jpg,.jpeg,.png,.webp"}
          hidden
          data-testid="wallpaper-file"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <p className="text-[11px] leading-relaxed text-muted">
          JPG, PNG o WebP desde la galería del móvil o el ordenador. Se optimiza
          (máx. 2560 px) y se guarda solo en este dispositivo; no se sube a
          ningún sitio salvo que actives “Guardar en mi cuenta”.
        </p>
        {cloudOk && (
          <Row
            title="Guardar mi foto en mi cuenta"
            desc="Opcional. Se guarda en tu almacenamiento privado para verla en tus otros dispositivos."
          >
            <Switch
              checked={a.wallpaperCloud}
              disabled={busy || (!photo.url && !a.wallpaperCloud)}
              onCheckedChange={(v) => void toggleCloud(v)}
              aria-label="Guardar mi foto en mi cuenta"
            />
          </Row>
        )}
      </div>

      {/* ------------------------------ gallery + adjustments ------------------------------ */}
      <div className="min-w-0 space-y-4">
        <div
          className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-none"
          role="tablist"
          aria-label="Categorías de fondos"
        >
          {(
            [
              { id: "all", label: "Todos" },
              ...WALLPAPER_CATEGORIES,
              { id: "effects", label: "Efectos" },
            ] as { id: Tab; label: string }[]
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={tab === c.id}
              onClick={() => setTab(c.id)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1 text-xs transition",
                tab === c.id
                  ? "border-accent/50 bg-accent/15 text-fg"
                  : "border-white/10 text-muted hover:border-white/20 hover:text-fg",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div
          className="grid max-h-[22rem] grid-cols-2 gap-2 overflow-y-auto pr-1 scrollbar-thin sm:grid-cols-3"
          data-testid="wallpaper-gallery"
        >
          {tab !== "effects" && (
            <>
              <Tile
                label="Automático"
                sub="Según el tema"
                on={sel("wallpaper", "auto")}
                onClick={() =>
                  upd({
                    background: "wallpaper",
                    wallpaperId: "auto",
                    wallpaperOn: true,
                  })
                }
                img={wallpaperThumb(resolveWallpaperId("auto", mode))}
              >
                <Sparkles className="absolute top-1.5 right-1.5 size-3.5 text-snow drop-shadow" />
              </Tile>
              {hasPhoto && (
                <Tile
                  label="Tu foto"
                  sub={pending ? "Sin aplicar" : "Este dispositivo"}
                  on={sel("photo")}
                  onClick={() =>
                    upd({ background: "photo", wallpaperOn: true })
                  }
                  img={photoUrl ?? undefined}
                />
              )}
              {!hasPhoto && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="glass-inset grid aspect-video place-items-center rounded-xl text-xs text-muted transition hover:text-fg"
                >
                  <span className="flex flex-col items-center gap-1">
                    <ImagePlus className="size-4" /> Tu foto
                  </span>
                </button>
              )}
            </>
          )}
          {tiles.map((w) => (
            <Tile
              key={w.id}
              label={w.name}
              on={sel("wallpaper", w.id)}
              onClick={() =>
                upd({
                  background: "wallpaper",
                  wallpaperId: w.id,
                  wallpaperOn: true,
                })
              }
              img={wallpaperThumb(w.id)}
              testId={`wp-${w.id}`}
            />
          ))}
          {(tab === "all" || tab === "effects") &&
            EFFECTS.map((e) => (
              <Tile
                key={e.id}
                label={e.label}
                sub="Efecto"
                on={draft.background === e.id}
                onClick={() => upd({ background: e.id })}
                css={e.preview}
                testId={`wp-effect-${e.id}`}
              />
            ))}
        </div>

        <div className="space-y-3.5">
          <Row
            title="Mostrar fondo"
            desc="Apagado: solo el degradado ambiental"
          >
            <Switch
              checked={draft.wallpaperOn}
              onCheckedChange={(v) => upd({ wallpaperOn: v })}
              aria-label="Mostrar fondo"
            />
          </Row>
          <div
            className={cn(
              "grid gap-3.5 sm:grid-cols-2",
              (!draft.wallpaperOn || !previewUrl) &&
                "pointer-events-none opacity-45",
            )}
          >
            <Field label="Desenfoque" hint={`${draft.wpBlur}px`}>
              <Slider
                value={draft.wpBlur}
                min={0}
                max={24}
                step={1}
                onChange={(v) => upd({ wpBlur: v })}
                label="Desenfoque del fondo"
                valueText={`${draft.wpBlur}px`}
              />
            </Field>
            <Field
              label="Oscurecimiento"
              hint={`${Math.round(draft.photoDim * 100)}%`}
            >
              <Slider
                value={draft.photoDim}
                min={0}
                max={0.9}
                step={0.05}
                onChange={(v) => upd({ photoDim: v })}
                label="Oscurecimiento del fondo"
                valueText={`${Math.round(draft.photoDim * 100)}%`}
              />
            </Field>
            <Field
              label="Intensidad"
              hint={`${Math.round(draft.wpIntensity * 100)}%`}
            >
              <Slider
                value={draft.wpIntensity}
                min={0.2}
                max={1}
                step={0.05}
                onChange={(v) => upd({ wpIntensity: v })}
                label="Intensidad del fondo"
                valueText={`${Math.round(draft.wpIntensity * 100)}%`}
              />
            </Field>
            <Field label="Escala" hint={`${Math.round(draft.wpScale * 100)}%`}>
              <Slider
                value={draft.wpScale}
                min={1}
                max={2}
                step={0.05}
                onChange={(v) => upd({ wpScale: v })}
                label="Escala del fondo"
                valueText={`${Math.round(draft.wpScale * 100)}%`}
              />
            </Field>
            <Field label="Posición horizontal" hint={`${draft.wpPosX}%`}>
              <Slider
                value={draft.wpPosX}
                min={0}
                max={100}
                step={1}
                onChange={(v) => upd({ wpPosX: v })}
                label="Posición horizontal del fondo"
                valueText={`${draft.wpPosX}%`}
              />
            </Field>
            <Field label="Posición vertical" hint={`${draft.wpPosY}%`}>
              <Slider
                value={draft.wpPosY}
                min={0}
                max={100}
                step={1}
                onChange={(v) => upd({ wpPosY: v })}
                label="Posición vertical del fondo"
                valueText={`${draft.wpPosY}%`}
              />
            </Field>
            <Field label="Ajuste">
              <Segmented<AppearanceSettings["wpFit"]>
                size="sm"
                value={draft.wpFit}
                onChange={(v) => upd({ wpFit: v })}
                options={[
                  { value: "cover", label: "Cubrir" },
                  { value: "contain", label: "Contener" },
                ]}
              />
            </Field>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="¿Eliminar tu foto de fondo?"
        description={
          a.wallpaperCloud
            ? "Se borra de este dispositivo y de tu cuenta."
            : "Se borra de este dispositivo."
        }
        confirmLabel="Eliminar"
        danger
        onConfirm={() => void removePhoto()}
      />
    </div>
  );
}

function Tile({
  label,
  sub,
  on,
  onClick,
  img,
  css,
  testId,
  children,
}: {
  label: string;
  sub?: string;
  on: boolean;
  onClick: () => void;
  img?: string;
  css?: string;
  testId?: string;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      data-testid={testId}
      className={cn(
        "group relative aspect-video overflow-hidden rounded-xl border text-left transition duration-300",
        on
          ? "border-accent/70 ring-2 ring-accent/40"
          : "border-white/10 hover:border-white/25",
      )}
    >
      {img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={img}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.04]"
        />
      ) : (
        <span className="absolute inset-0" style={{ background: css }} />
      )}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 pt-4 pb-1.5">
        <span className="block truncate text-[11px] font-medium text-snow">
          {label}
        </span>
        {sub && (
          <span className="block truncate text-[10px] text-snow/70">{sub}</span>
        )}
      </span>
      {on && (
        <span className="absolute top-1.5 left-1.5 grid size-5 place-items-center rounded-full bg-accent text-black">
          <Check className="size-3" />
        </span>
      )}
      {children}
    </button>
  );
}
