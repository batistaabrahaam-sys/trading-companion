"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Maximize2, Move, ZoomIn, ZoomOut } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { canvasFor, canvasToBlob, decodeImage } from "@/lib/image-tools";
import { cn } from "@/lib/utils";

/** Pictures with their size in the page and in the file. */
const SHAPES = {
  avatar: { title: "Ajustar foto de perfil", ratio: 1, width: 1024 },
  cover: { title: "Ajustar portada", ratio: 3, width: 1800 },
} as const;
export type PhotoShape = keyof typeof SHAPES;

/** Longest side kept in memory: phone photos are bigger than iOS lets a canvas be. */
const WORK_SIDE = 2400;
const MAX_ZOOM = 5;

/** Position of the photo: centre moved by x, y (in frame widths) and zoom over "fills the frame" (1). */
interface View {
  x: number;
  y: number;
  z: number;
}
const START: View = { x: 0, y: 0, z: 1 };

interface Photo {
  canvas: HTMLCanvasElement;
  /** tiny copy: enlarged, it is the blurred background behind a photo smaller than the frame */
  blur: HTMLCanvasElement;
}

/** Photo size in frame widths at zoom 1 (it fills the frame). */
function cover(p: Photo, ratio: number) {
  const w = p.canvas.width / p.canvas.height;
  return w > ratio ? { w: w / ratio, h: 1 / ratio } : { w: 1, h: 1 / w };
}
/** Zoom at which the whole photo is visible. */
const minZoom = (p: Photo, ratio: number) => {
  const c = cover(p, ratio);
  return Math.min(1, 1 / c.w, 1 / ratio / c.h);
};
/** The photo never leaves an empty edge where it can fill it. */
function clamp(v: View, p: Photo, ratio: number): View {
  const z = Math.min(MAX_ZOOM, Math.max(minZoom(p, ratio), v.z));
  const c = cover(p, ratio);
  const mx = Math.max(0, (c.w * z - 1) / 2);
  const my = Math.max(0, (c.h * z - 1 / ratio) / 2);
  return { x: Math.min(mx, Math.max(-mx, v.x)), y: Math.min(my, Math.max(-my, v.y)), z };
}

/** The same drawing for the preview and for the file: what you see is what is saved. */
function paint(c: HTMLCanvasElement, p: Photo, v: View, ratio: number) {
  const ctx = c.getContext("2d")!;
  const W = c.width;
  const k = cover(p, ratio);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const draw = (img: HTMLCanvasElement, z: number, x: number, y: number) => ctx.drawImage(img, W / 2 + (x - (k.w * z) / 2) * W, c.height / 2 + (y - (k.h * z) / 2) * W, k.w * z * W, k.h * z * W);
  ctx.fillStyle = "#0b1020";
  ctx.fillRect(0, 0, W, c.height);
  if (v.z < 1) {
    draw(p.blur, 1.15, 0, 0);
    ctx.fillStyle = "rgb(0 0 0 / 0.25)";
    ctx.fillRect(0, 0, W, c.height);
  }
  draw(p.canvas, v.z, v.x, v.y);
}

/** Move and resize a photo before using it. `file` opens it; `onDone` gets the picture already cut. */
export function PhotoCropper({ file, shape, onDone, onCancel }: { file: Blob | null; shape: PhotoShape; onDone: (f: File) => void; onCancel: () => void }) {
  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onCancel()}>
      {file && (
        <DialogContent title={SHAPES[shape].title} description="Arrástrala para moverla. Amplía o reduce con dos dedos o con la barra." className="max-w-md">
          <Editor key={shape} file={file} shape={shape} onDone={onDone} onCancel={onCancel} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function Editor({ file, shape, onDone, onCancel }: { file: Blob; shape: PhotoShape; onDone: (f: File) => void; onCancel: () => void }) {
  const { ratio, width } = SHAPES[shape];
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [view, setView] = useState<View>(START);
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const cancel = useRef(onCancel);
  useEffect(() => {
    cancel.current = onCancel;
  });

  useEffect(() => {
    let gone = false;
    decodeImage(file).then(
      (img) => {
        const k = Math.min(1, WORK_SIDE / Math.max(img.width, img.height));
        const canvas = canvasFor(Math.max(1, Math.round(img.width * k)), Math.max(1, Math.round(img.height * k)));
        canvas.getContext("2d")!.drawImage(img.source, 0, 0, canvas.width, canvas.height);
        img.close();
        const blur = canvasFor(12, Math.max(1, Math.round((12 * canvas.height) / canvas.width)));
        blur.getContext("2d")!.drawImage(canvas, 0, 0, blur.width, blur.height);
        if (!gone) setPhoto({ canvas, blur });
      },
      () => {
        if (gone) return;
        toast.error("No se pudo leer la imagen. Prueba con JPG o PNG.");
        cancel.current();
      },
    );
    return () => {
      gone = true;
    };
  }, [file]);

  const change = useCallback((f: (v: View) => View) => photo && setView((v) => clamp(f(v), photo, ratio)), [photo, ratio]);

  useEffect(() => {
    if (photo && preview.current) paint(preview.current, photo, view, ratio);
  }, [photo, view, ratio]);

  /** Zoom keeping the point under the fingers (in frame widths from the centre) in place. */
  const zoomAt = useCallback(
    (factor: number, px = 0, py = 0) =>
      change((v) => {
        const z = photo ? Math.min(MAX_ZOOM, Math.max(minZoom(photo, ratio), v.z * factor)) : v.z;
        const k = z / v.z;
        return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
      }),
    [change, photo, ratio],
  );

  // React's wheel listener is passive: it could not stop the dialog from scrolling
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * 0.0016), (e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top - r.height / 2) / r.width);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const onMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const f = fingers.current;
    const before = f.get(e.pointerId);
    if (!before) return;
    const r = e.currentTarget.getBoundingClientRect();
    const now = { x: e.clientX, y: e.clientY };
    const other = [...f].find(([id]) => id !== e.pointerId)?.[1];
    f.set(e.pointerId, now);
    // with two fingers each one moves the photo half
    const share = other ? 0.5 : 1;
    change((v) => ({ ...v, x: v.x + ((now.x - before.x) / r.width) * share, y: v.y + ((now.y - before.y) / r.width) * share }));
    if (other) {
      const d0 = Math.hypot(before.x - other.x, before.y - other.y);
      const d1 = Math.hypot(now.x - other.x, now.y - other.y);
      if (d0 > 8) zoomAt(d1 / d0, ((now.x + other.x) / 2 - r.left) / r.width - 0.5, ((now.y + other.y) / 2 - r.top - r.height / 2) / r.width);
    }
  };
  const release = (e: React.PointerEvent) => void fingers.current.delete(e.pointerId);
  const onKey = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] }[e.key];
    if (step) change((v) => ({ ...v, x: v.x + step[0], y: v.y + step[1] }));
    else if (e.key === "+" || e.key === "=") zoomAt(1.1);
    else if (e.key === "-") zoomAt(1 / 1.1);
    else return;
    e.preventDefault();
  };

  const use = async () => {
    if (!photo) return;
    setBusy(true);
    const c = canvasFor(width, Math.round(width / ratio));
    paint(c, photo, view, ratio);
    let blob = await canvasToBlob(c, "image/webp", 0.92);
    if (blob?.type !== "image/webp") blob = await canvasToBlob(c, "image/jpeg", 0.92);
    setBusy(false);
    if (!blob) return void toast.error("No se pudo preparar la foto. Inténtalo de nuevo.");
    onDone(new File([blob], `foto.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type }));
  };

  // the bar is logarithmic, so each stretch changes the size by the same proportion
  const lo = photo ? Math.log(minZoom(photo, ratio)) : 0;
  const hi = Math.log(MAX_ZOOM);
  const whole = photo ? minZoom(photo, ratio) : 1;

  return (
    <div className="space-y-4">
      <div className="relative mx-auto overflow-hidden rounded-2xl bg-black/40" style={{ aspectRatio: ratio, maxWidth: ratio === 1 ? "min(100%, 46dvh)" : undefined }}>
        <canvas
          ref={preview}
          width={900}
          height={Math.round(900 / ratio)}
          tabIndex={0}
          role="img"
          aria-label="Foto. Muévela con las flechas y cambia su tamaño con más y menos."
          data-testid="crop-area"
          className="block size-full cursor-grab touch-none select-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent active:cursor-grabbing"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            if (fingers.current.size < 2) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }}
          onPointerMove={onMove}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onKeyDown={onKey}
        />
        {/* what stays outside the circle is darkened */}
        <div aria-hidden className={cn("pointer-events-none absolute inset-0", shape === "avatar" ? "rounded-full shadow-[0_0_0_999px_rgb(4_7_14/0.62)] ring-2 ring-white/70 ring-inset" : "rounded-2xl ring-2 ring-white/40 ring-inset")} />
        {!photo && <Loader2 className="absolute inset-0 m-auto size-6 animate-spin text-white/70" />}
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Reducir" disabled={!photo} onClick={() => zoomAt(1 / 1.15)}>
          <ZoomOut />
        </Button>
        <Slider value={photo ? Math.log(view.z) : 0} min={lo} max={hi} step={0.005} onChange={(n) => zoomAt(Math.exp(n) / view.z)} label="Tamaño de la foto" valueText={`${Math.round(view.z * 100)} %`} className="flex-1" />
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Ampliar" disabled={!photo} onClick={() => zoomAt(1.15)}>
          <ZoomIn />
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="glass" disabled={!photo} onClick={() => setView(START)}>
          <Move /> Llenar
        </Button>
        {whole < 0.99 && (
          <Button type="button" size="sm" variant="glass" onClick={() => setView({ x: 0, y: 0, z: whole })}>
            <Maximize2 /> Foto completa
          </Button>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t border-white/6 pt-4">
        <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="button" variant="primary" disabled={!photo || busy} onClick={() => void use()} data-testid="crop-use">
          {busy && <Loader2 className="animate-spin" />} Usar foto
        </Button>
      </div>
    </div>
  );
}
