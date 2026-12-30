"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, ImagePlus, Loader2, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday } from "@/lib/store/hooks";
import type { GymWorkout } from "@/types/domain";
import type { MonthResult } from "@/lib/progress/monthly";
import { buildShareSummary, buildWorkoutShare } from "@/lib/share/summary";
import {
  FORMATS,
  RESOLUTIONS,
  STYLES,
  canvasToBlob,
  drawCard,
  drawWorkoutCard,
  readFonts,
  type CardFileType,
  type CardFormat,
  type CardKind,
  type CardResolution,
  type CardStyle,
  type DrawOptions,
} from "@/lib/share/card";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";

const options = <T extends string>(rec: Record<T, { label: string }>) =>
  (Object.keys(rec) as T[]).map((value) => ({ value, label: rec[value].label }));

/** "Compartir" on Mi progreso (whole month) and on Gym Zone (gym only): an image for Instagram or WhatsApp stories. */
export function ShareProgressButton({ month, kind = "month", label = "Compartir" }: { month: MonthResult; kind?: CardKind; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="glass" size="sm" data-testid={kind === "gym" ? "share-gym" : "share-progress"}>
          <Share2 /> {label}
        </Button>
      </DialogTrigger>
      {open ? <ShareContent month={month} initialKind={kind} /> : null}
    </Dialog>
  );
}

/** "Compartir" on one workout of Gym Zone. */
export function ShareWorkoutButton({ workout, variant = "ghost" }: { workout: GymWorkout; variant?: "ghost" | "glass" }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={variant} size="sm" data-testid="share-workout" aria-label={`Compartir ${workout.title}`}>
          <Share2 /> Compartir
        </Button>
      </DialogTrigger>
      {open ? <WorkoutContent workout={workout} /> : null}
    </Dialog>
  );
}

const MAX_PHOTO = 2400;

/** The chosen photo, decoded and shrunk (phone photos can be 50 MP: too big for a canvas on iOS). */
async function loadPhoto(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_PHOTO / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k);
    c.height = Math.round(img.naturalHeight * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type Draw = (canvas: HTMLCanvasElement, o: DrawOptions) => Promise<void>;

function WorkoutContent({ workout }: { workout: GymWorkout }) {
  const name = useAppStore((s) => s.settings.displayName);
  const draw = useMemo<Draw>(() => {
    const share = buildWorkoutShare(workout, name);
    return (c, o) => drawWorkoutCard(c, share, o);
  }, [workout, name]);
  return (
    <ShareDialogContent
      draw={draw}
      title="Compartir mi entrenamiento"
      description="Una imagen con tus ejercicios, series y pesos de ese día."
      shareTitle={workout.title}
      fileName={`entreno-${workout.date}`}
      data="Usa los datos de este entrenamiento, sin tus notas."
    />
  );
}

function ShareContent({ month, initialKind }: { month: MonthResult; initialKind: CardKind }) {
  const workouts = useCollection("gymWorkouts");
  const recaps = useCollection("recaps");
  const sessions = useCollection("sessions");
  const books = useCollection("books");
  const goals = useCollection("gymGoals");
  const monthly = useAppStore((s) => s.settings.monthly);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const tz = useAppStore((s) => s.settings.timezone);
  const name = useAppStore((s) => s.settings.displayName);
  const today = useToday();

  const [kind, setKind] = useState<CardKind>(initialKind);

  const draw = useMemo<Draw | null>(() => {
    if (!today) return null;
    const summary = buildShareSummary(month, { workouts, recaps, sessions, books, today, name, goals, monthly, weekStartsOn, tz });
    return (c, o) => drawCard(c, summary, { ...o, kind });
  }, [month, workouts, recaps, sessions, books, today, name, goals, monthly, weekStartsOn, tz, kind]);

  return (
    <ShareDialogContent
      draw={draw}
      title={kind === "gym" ? "Compartir mi mes en el gym" : "Compartir mi progreso"}
      description={kind === "gym" ? "Una imagen con tus entrenamientos, series, racha y pin del gym." : "Una imagen con tu mes: tareas, pines, gym y trading."}
      shareTitle={kind === "gym" ? "Mi mes en el gym" : "Mi progreso mensual"}
      fileName={`${kind === "gym" ? "gym-" : ""}${month.month}`}
      data="La imagen solo usa tus datos reales de este mes."
    >
      <Choice label="Contenido">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { value: "month", label: "Todo el mes" },
            { value: "gym", label: "Solo gym" },
          ]}
          size="sm"
          className="[&_span]:whitespace-nowrap"
        />
      </Choice>
    </ShareDialogContent>
  );
}

function ShareDialogContent({
  draw,
  title,
  description,
  shareTitle,
  fileName,
  data,
  children,
}: {
  /** null while the data is not ready */
  draw: Draw | null;
  title: string;
  description: string;
  shareTitle: string;
  fileName: string;
  /** what the picture shows, for the note at the bottom */
  data: string;
  children?: React.ReactNode;
}) {
  const [format, setFormat] = useState<CardFormat>("story");
  const [style, setStyle] = useState<CardStyle>("night");
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null);
  const [photoName, setPhotoName] = useState("");
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [resolution, setResolution] = useState<CardResolution>("hd");
  const [type, setType] = useState<CardFileType>("png");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  // the preview is drawn at HD; the file uses the resolution chosen
  useEffect(() => {
    if (!draw) return;
    let alive = true;
    void (async () => {
      await document.fonts.ready;
      const c = document.createElement("canvas");
      await draw(c, { format, style, resolution: "hd", fonts: readFonts(), photo });
      if (alive) setPreview(c.toDataURL("image/jpeg", 0.85));
    })();
    return () => {
      alive = false;
    };
  }, [draw, format, style, photo]);

  const render = async () => {
    if (!draw) throw new Error("Sin datos");
    canvas.current ??= document.createElement("canvas");
    await document.fonts.ready;
    await draw(canvas.current, { format, style, resolution, fonts: readFonts(), photo });
    const blob = await canvasToBlob(canvas.current, type);
    const file = new File([blob], `penguin-companion-${fileName}-${format}.${type === "jpeg" ? "jpg" : "png"}`, { type: blob.type });
    return file;
  };

  const download = (file: File) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const share = async () => {
    setBusy(true);
    try {
      const file = await render();
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: shareTitle });
        } catch (e) {
          if ((e as Error).name !== "AbortError") throw e;
        }
      } else {
        download(file);
        toast.message("Imagen descargada", { description: "Este navegador no comparte archivos: súbela desde tu galería." });
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo compartir");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      download(await render());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear la imagen");
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      setPhoto(await loadPhoto(file));
      setPhotoName(file.name);
    } catch {
      toast.error("No se pudo abrir esa imagen");
    }
  };

  const ratio = format === "story" ? "9 / 16" : format === "post" ? "4 / 5" : "1 / 1";
  const out = `${RESOLUTIONS[resolution].width} × ${Math.round((FORMATS[format].height * RESOLUTIONS[resolution].width) / 1080)} px`;

  return (
    <DialogContent
      title={title}
      description={description}
      className="sm:max-w-3xl"
    >
      <div className="grid gap-5 overflow-y-auto p-5 sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <div className="mx-auto w-full max-w-[10rem] sm:max-w-[15rem]">
          <div className="glass-inset overflow-hidden rounded-2xl" style={{ aspectRatio: ratio }}>
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="Vista previa de la imagen para compartir" className="size-full object-cover" data-testid="share-preview" />
            ) : (
              <div className="grid size-full place-items-center text-muted">
                <Loader2 className="size-5 animate-spin" />
              </div>
            )}
          </div>
          <p className="mt-2 text-center text-[11px] text-muted">{FORMATS[format].hint}</p>
        </div>

        <div className="space-y-4">
          {children}
          <Choice label="Formato">
            <Segmented value={format} onChange={setFormat} options={options(FORMATS)} size="sm" />
          </Choice>
          <Choice label="Estilo">
            <Segmented value={style} onChange={setStyle} options={options(STYLES)} size="sm" className="[&_span]:whitespace-nowrap" />
          </Choice>
          <Choice label="Fondo" hint={photo ? "Tu foto" : "El del estilo"}>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                className="hidden"
                data-testid="share-photo"
                onChange={(e) => {
                  void pickPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <Button variant="glass" size="sm" onClick={() => fileInput.current?.click()}>
                <ImagePlus /> {photo ? "Cambiar foto" : "Usar mi foto"}
              </Button>
              {photo ? (
                <Button variant="ghost" size="sm" onClick={() => setPhoto(null)} aria-label="Quitar mi foto del fondo">
                  <X /> <span className="max-w-[8rem] truncate">{photoName || "Quitar"}</span>
                </Button>
              ) : null}
            </div>
          </Choice>
          <Choice label="Resolución" hint={out}>
            <Segmented value={resolution} onChange={setResolution} options={options(RESOLUTIONS)} size="sm" />
          </Choice>
          <Choice label="Archivo" hint={type === "png" ? "Máxima calidad" : "Más ligero"}>
            <Segmented
              value={type}
              onChange={setType}
              options={[
                { value: "png", label: "PNG" },
                { value: "jpeg", label: "JPG" },
              ]}
              size="sm"
            />
          </Choice>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="primary" onClick={share} disabled={busy || !draw} data-testid="share-send">
              {busy ? <Loader2 className="animate-spin" /> : <Share2 />} Compartir
            </Button>
            <Button variant="glass" onClick={save} disabled={busy || !draw} data-testid="share-download">
              <Download /> Descargar
            </Button>
          </div>
          <p className="text-[11px] leading-snug text-muted">
            En el móvil, «Compartir» abre Instagram, WhatsApp y el resto de apps. {data} Tu foto no se sube a ningún sitio: la imagen se crea en tu dispositivo.
          </p>
        </div>
      </div>
    </DialogContent>
  );
}

function Choice({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium">{label}</span>
        {hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}
