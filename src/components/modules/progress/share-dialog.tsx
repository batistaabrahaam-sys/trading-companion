"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Loader2, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday } from "@/lib/store/hooks";
import type { MonthResult } from "@/lib/progress/monthly";
import { buildShareSummary } from "@/lib/share/summary";
import {
  FORMATS,
  RESOLUTIONS,
  STYLES,
  canvasToBlob,
  drawCard,
  readFonts,
  type CardFileType,
  type CardFormat,
  type CardResolution,
  type CardStyle,
} from "@/lib/share/card";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";

const options = <T extends string>(rec: Record<T, { label: string }>) =>
  (Object.keys(rec) as T[]).map((value) => ({ value, label: rec[value].label }));

/** "Compartir" on Mi progreso: an image of the month for Instagram or WhatsApp stories. */
export function ShareProgressButton({ month }: { month: MonthResult }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="glass" size="sm" data-testid="share-progress">
          <Share2 /> Compartir
        </Button>
      </DialogTrigger>
      {open ? <ShareContent month={month} /> : null}
    </Dialog>
  );
}

function ShareContent({ month }: { month: MonthResult }) {
  const workouts = useCollection("gymWorkouts");
  const recaps = useCollection("recaps");
  const sessions = useCollection("sessions");
  const books = useCollection("books");
  const name = useAppStore((s) => s.settings.displayName);
  const today = useToday();

  const [format, setFormat] = useState<CardFormat>("story");
  const [style, setStyle] = useState<CardStyle>("night");
  const [resolution, setResolution] = useState<CardResolution>("hd");
  const [type, setType] = useState<CardFileType>("png");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);

  const summary = useMemo(
    () => (today ? buildShareSummary(month, { workouts, recaps, sessions, books, today, name }) : null),
    [month, workouts, recaps, sessions, books, today, name],
  );

  // the preview is drawn at HD; the file uses the resolution chosen
  useEffect(() => {
    if (!summary) return;
    let alive = true;
    void (async () => {
      await document.fonts.ready;
      const c = document.createElement("canvas");
      await drawCard(c, summary, { format, style, resolution: "hd", fonts: readFonts() });
      if (alive) setPreview(c.toDataURL("image/jpeg", 0.85));
    })();
    return () => {
      alive = false;
    };
  }, [summary, format, style]);

  const render = async () => {
    if (!summary) throw new Error("Sin datos");
    canvas.current ??= document.createElement("canvas");
    await document.fonts.ready;
    await drawCard(canvas.current, summary, { format, style, resolution, fonts: readFonts() });
    const blob = await canvasToBlob(canvas.current, type);
    const file = new File([blob], `penguin-companion-${month.month}-${format}.${type === "jpeg" ? "jpg" : "png"}`, { type: blob.type });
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
          await navigator.share({ files: [file], title: "Mi progreso mensual" });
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

  const ratio = format === "story" ? "9 / 16" : format === "post" ? "4 / 5" : "1 / 1";
  const out = `${RESOLUTIONS[resolution].width} × ${Math.round((FORMATS[format].height * RESOLUTIONS[resolution].width) / 1080)} px`;

  return (
    <DialogContent title="Compartir mi progreso" description="Una imagen con tu mes: tareas, pines, gym y trading." className="sm:max-w-3xl">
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
          <Choice label="Formato">
            <Segmented value={format} onChange={setFormat} options={options(FORMATS)} size="sm" />
          </Choice>
          <Choice label="Estilo">
            <Segmented value={style} onChange={setStyle} options={options(STYLES)} size="sm" />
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
            <Button variant="primary" onClick={share} disabled={busy || !summary} data-testid="share-send">
              {busy ? <Loader2 className="animate-spin" /> : <Share2 />} Compartir
            </Button>
            <Button variant="glass" onClick={save} disabled={busy || !summary} data-testid="share-download">
              <Download /> Descargar
            </Button>
          </div>
          <p className="text-[11px] leading-snug text-muted">
            En el móvil, «Compartir» abre Instagram, WhatsApp y el resto de apps. La imagen solo usa tus datos reales de este mes.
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
