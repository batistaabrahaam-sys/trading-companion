"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Loader2, RotateCcw, ShieldCheck, SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";

const LONG_SIDE = 640;
type Problem = { text: string; retry: boolean };

const CAMERA: Record<string, string> = {
  NotAllowedError: "La app no tiene permiso para usar la cámara. Actívalo en los ajustes de tu teléfono o navegador y vuelve a intentarlo.",
  NotFoundError: "Este dispositivo no tiene cámara. El entreno se confirma desde un teléfono.",
  NotReadableError: "Otra app está usando la cámara. Ciérrala y vuelve a intentarlo.",
};

/**
 * Last step of a workout: a photo taken right now, in the gym. Only the live camera, never a saved picture. It is made small,
 * checked by /api/gym/check, and it exists only in memory until the answer arrives.
 */
export function PhotoCheck({ onBack, onConfirmed }: { onBack: () => void; onConfirmed: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  }, []);

  useEffect(() => {
    let gone = false;
    const open = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotFoundError");
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 } } });
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        // the phone turns the camera off when the app goes to the background
        s.getVideoTracks()[0]?.addEventListener("ended", () => {
          if (gone) return;
          setReady(false);
          setProblem({ text: "La cámara se cerró.", retry: true });
        });
        const v = video.current;
        if (!v) return;
        v.srcObject = s;
        await v.play();
      } catch (e) {
        if (gone) return;
        const name = e instanceof DOMException ? e.name : "";
        if (name === "AbortError") return;
        setProblem({ text: CAMERA[name] ?? "No se pudo abrir la cámara.", retry: true });
      }
    };
    void open();
    return () => {
      gone = true;
      stop();
    };
  }, [facing, attempt, stop]);

  // the picture leaves the memory of the page as soon as it is not shown
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  const again = () => {
    setPhoto(null);
    setProblem(null);
    setReady(false);
    setAttempt((n) => n + 1);
  };

  const shoot = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const k = Math.min(1, LONG_SIDE / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * k);
    canvas.height = Math.round(v.videoHeight * k);
    canvas.getContext("2d")?.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        canvas.width = canvas.height = 0;
        if (!blob) return;
        setPhoto({ blob, url: URL.createObjectURL(blob) });
        setReady(false);
        stop();
      },
      "image/jpeg",
      0.75,
    );
  };

  const send = async () => {
    if (!photo || checking) return;
    setChecking(true);
    setProblem(null);
    try {
      const res = await fetch("/api/gym/check", { method: "POST", headers: { "content-type": "image/jpeg" }, body: photo.blob, signal: AbortSignal.timeout(30_000) });
      const r = (await res.json().catch(() => ({}))) as { ok?: boolean; reason?: string | null; left?: number };
      if (res.ok && r.ok) {
        setPhoto(null);
        onConfirmed();
        return;
      }
      if (res.ok) {
        setPhoto(null); // refused: gone too
        const left = r.left === 1 ? " Te queda 1 intento hoy." : r.left === 0 ? " Era tu último intento de hoy." : "";
        setProblem({ text: (r.reason === "screen" ? "Parece la foto de una pantalla o de una imagen. Haz la foto en el lugar donde entrenas." : "No reconocemos un gimnasio en la foto. Aléjate un poco y que se vean las máquinas, las pesas o el lugar donde entrenas.") + left, retry: r.left !== 0 });
      } else if (res.status === 429) {
        setPhoto(null);
        setProblem({ text: "Ya usaste todos los intentos de hoy.", retry: false });
      } else if (res.status === 401) setProblem({ text: "Inicia sesión para confirmar tu entreno.", retry: false });
      else setProblem({ text: "No se pudo comprobar la foto. Envíala otra vez.", retry: false });
    } catch {
      setProblem({ text: "No hay conexión. Tu entreno sigue aquí: envía la foto otra vez cuando vuelva.", retry: false });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="photo-check">
      <div>
        <h3 className="font-display text-base font-semibold">Confirma tu entreno</h3>
        <p className="mt-1 text-sm text-muted">Haz una foto ahora mismo donde se vea el gimnasio o el lugar donde entrenas.</p>
      </div>

      <div hidden={!!problem && !photo} className="relative mx-auto aspect-[3/4] max-h-[46dvh] w-full max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-black">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picture in memory
          <img src={photo.url} alt="La foto que vas a enviar" className="absolute inset-0 size-full object-cover" />
        ) : (
          <video ref={video} playsInline muted autoPlay onPlaying={() => setReady(true)} className="absolute inset-0 size-full object-cover" aria-label="Cámara" />
        )}
        {!photo && !ready && !problem && <Loader2 className="absolute inset-0 m-auto size-6 animate-spin text-white/70" />}
        {checking && (
          <div className="absolute inset-0 grid place-items-center bg-black/55 text-sm font-medium text-white">
            <span className="flex items-center gap-2">
              <Loader2 className="size-4 animate-spin" /> Comprobando…
            </span>
          </div>
        )}
        {!photo && ready && (
          <button
            type="button"
            aria-label="Cambiar de cámara"
            onClick={() => {
              setReady(false);
              setFacing((f) => (f === "user" ? "environment" : "user"));
            }}
            className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-black/50 text-white backdrop-blur"
          >
            <SwitchCamera className="size-5" />
          </button>
        )}
      </div>

      {problem && (
        <p role="alert" className="rounded-xl border border-[rgb(var(--orange)/0.35)] bg-[rgb(var(--orange)/0.1)] px-3 py-2.5 text-sm">
          {problem.text}
        </p>
      )}

      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" onClick={onBack} disabled={checking}>
          Volver
        </Button>
        {photo ? (
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={again} disabled={checking}>
              <RotateCcw /> Repetir
            </Button>
            <Button type="button" variant="primary" onClick={send} disabled={checking}>
              Enviar foto
            </Button>
          </div>
        ) : problem ? (
          problem.retry && (
            <Button type="button" variant="primary" onClick={again}>
              <Camera /> Intentar de nuevo
            </Button>
          )
        ) : (
          <Button type="button" variant="primary" onClick={shoot} disabled={!ready}>
            <Camera /> Hacer foto
          </Button>
        )}
      </div>

      <p className="flex items-start gap-2 text-[11px] text-muted">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
        Una inteligencia artificial mira la foto solo para reconocer el lugar. No se guarda ni la ve nadie: se borra en cuanto hay respuesta.
      </p>
    </div>
  );
}
