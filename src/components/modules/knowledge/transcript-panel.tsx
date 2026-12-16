"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Captions, FileUp, LocateFixed, RefreshCw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { fmtTime } from "@/lib/knowledge/time";
import { norm } from "@/lib/knowledge/text";
import { parseTranscript, SOURCE_LABEL, TranscriptParseError, type Segment, type Transcript, type TranscriptSource } from "@/lib/knowledge/transcript";
import { deleteTranscript, saveTranscript } from "@/lib/knowledge/transcripts";
import type { VideoItem } from "@/lib/knowledge/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { EmptyState, GlassPanel, PanelHeader } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { useClock, type Clock } from "./player";

/* ---------------------------- import dialog ---------------------------- */

export function ImportTranscriptDialog({
  open,
  onOpenChange,
  video,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  video: VideoItem;
  onSaved: (t: Transcript) => void;
}) {
  const [raw, setRaw] = useState("");
  const [file, setFile] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const setOpen = (v: boolean) => {
    if (!v) {
      setRaw("");
      setFile("");
    }
    onOpenChange(v);
  };

  const parsed = useMemo((): { ok: true; source: TranscriptSource; segments: Segment[] } | { ok: false; error: string } | null => {
    if (!raw.trim()) return null;
    try {
      const r = parseTranscript(raw, file);
      const last = r.segments[r.segments.length - 1];
      // A transcript that runs well past the end of the video belongs to another video.
      if (video.durationSec > 0 && last.start > video.durationSec * 1.05 + 10)
        return {
          ok: false,
          error: `Las marcas de tiempo llegan a ${fmtTime(last.start)} pero el vídeo dura ${fmtTime(video.durationSec)}. ¿Es la transcripción de otro vídeo?`,
        };
      return { ok: true, ...r };
    } catch (e) {
      return {
        ok: false,
        error: e instanceof TranscriptParseError ? e.message : "No se pudo leer el texto.",
      };
    }
  }, [raw, file, video.durationSec]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 5_000_000) return toast.error("El archivo es demasiado grande (máx. 5 MB).");
    setFile(f.name);
    setRaw(await f.text());
  };

  const save = async () => {
    if (!parsed?.ok) return;
    setBusy(true);
    const t: Transcript = {
      videoId: video.id,
      source: parsed.source,
      language: null,
      segments: parsed.segments,
      importedAt: new Date().toISOString(),
    };
    try {
      const { cloud } = await saveTranscript(t);
      onSaved(t);
      setOpen(false);
      toast.success(cloud ? "Transcripción guardada y sincronizada" : "Transcripción guardada en este dispositivo");
    } catch {
      toast.error("No se pudo guardar la transcripción.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent title="Importar transcripción" description="La IA usará este texto, con sus minutos, como fuente principal." className="max-w-2xl">
        <div className="scrollbar-thin space-y-4 overflow-y-auto px-5 py-4">
          <ol className="glass-inset list-decimal space-y-1 rounded-xl py-3 pr-3 pl-8 text-[12.5px] text-muted marker:text-accent">
            <li>
              Abre el vídeo en YouTube{" "}
              <a className="text-accent hover:underline" href={video.url} target="_blank" rel="noopener noreferrer">
                (abrir)
              </a>{" "}
              y pulsa <b className="text-fg">«…más»</b> en la descripción.
            </li>
            <li>
              Pulsa <b className="text-fg">«Mostrar transcripción»</b>. Se abre un panel con minutos y texto.
            </li>
            <li>Selecciona todo el texto de ese panel, cópialo y pégalo aquí abajo (con los minutos).</li>
            <li>
              O sube un archivo de subtítulos <b className="text-fg">.srt</b> o <b className="text-fg">.vtt</b> del vídeo.
            </li>
          </ol>
          <Textarea
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setFile("");
            }}
            placeholder={"0:00\nBienvenidos, hoy vamos a ver…\n0:07\nLo primero es la liquidez…"}
            aria-label="Texto de la transcripción"
            className="min-h-44 font-mono text-[12px]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".srt,.vtt,.txt,text/vtt,application/x-subrip,text/plain"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0])}
              aria-label="Archivo de subtítulos"
            />
            <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              <FileUp /> Subir .srt / .vtt
            </Button>
            {file && <span className="truncate text-xs text-muted">{file}</span>}
          </div>
          {parsed && (
            <div
              role="status"
              className={cn(
                "rounded-xl border px-3 py-2 text-[12.5px]",
                parsed.ok ? "border-emerald/30 bg-emerald/8 text-emerald" : "border-orange/30 bg-orange/8 text-orange",
              )}
            >
              {parsed.ok ? (
                <>
                  {parsed.segments.length} fragmentos con minuto · de {fmtTime(parsed.segments[0].start)} a{" "}
                  {fmtTime(parsed.segments[parsed.segments.length - 1].end)} · {SOURCE_LABEL[parsed.source]}
                </>
              ) : (
                <span className="flex items-start gap-1.5">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {parsed.error}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-white/6 px-5 py-3">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button variant="primary" disabled={!parsed?.ok || busy} onClick={save}>
            Guardar transcripción
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/* --------------------------- transcript panel -------------------------- */

export function TranscriptPanel({
  video,
  transcript,
  loading,
  clock,
  onSeek,
  onChange,
  className,
}: {
  video: VideoItem;
  transcript: Transcript | null;
  loading: boolean;
  clock: Clock;
  onSeek: (sec: number) => void;
  onChange: (t: Transcript | null) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [follow, setFollow] = useState(true);
  const { time } = useClock(clock);
  const list = useRef<HTMLOListElement>(null);

  const segs = useMemo(() => transcript?.segments ?? [], [transcript]);
  const nq = norm(q);
  const shown = useMemo(() => (nq ? segs.filter((s) => norm(s.text).includes(nq)) : segs), [segs, nq]);
  let current = -1;
  for (let i = 0; i < segs.length && segs[i].start <= time + 0.25; i++) current = i;

  useEffect(() => {
    if (!follow || nq || current < 0) return;
    const el = list.current?.querySelector<HTMLElement>(`[data-i="${current}"]`);
    const box = list.current?.parentElement;
    if (el && box)
      box.scrollTo({
        top: el.offsetTop - box.clientHeight / 3,
        behavior: "smooth",
      });
  }, [current, follow, nq]);

  const remove = async () => {
    if (!confirm("¿Eliminar la transcripción de este vídeo? Tus apuntes no se borran.")) return;
    await deleteTranscript(video.id);
    onChange(null);
    toast("Transcripción eliminada");
  };

  return (
    <GlassPanel className={cn("flex min-h-0 flex-col", className)} aria-label="Transcripción">
      <PanelHeader
        title="Transcripción"
        subtitle={transcript ? `${segs.length} fragmentos · ${SOURCE_LABEL[transcript.source]}` : loading ? "Buscando…" : "No disponible todavía"}
        icon={<Captions />}
        action={
          transcript && (
            <>
              <Button size="icon-sm" variant="ghost" aria-label="Reemplazar transcripción" title="Reemplazar" onClick={() => setOpen(true)}>
                <RefreshCw />
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Eliminar transcripción" title="Eliminar" onClick={remove}>
                <Trash2 />
              </Button>
            </>
          )
        }
      />
      {transcript ? (
        <>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar en la transcripción"
                aria-label="Buscar en la transcripción"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Button
              size="icon-sm"
              variant={follow ? "glass" : "ghost"}
              aria-pressed={follow}
              aria-label="Seguir el vídeo"
              title="Seguir el vídeo"
              onClick={() => setFollow((v) => !v)}
              className={follow ? "text-accent" : undefined}
            >
              <LocateFixed />
            </Button>
          </div>
          <div className="scrollbar-thin relative -mr-2 mt-3 min-h-0 flex-1 overflow-y-auto pr-2">
            <ol ref={list} className="relative space-y-0.5">
              {shown.map((s) => {
                const i = segs.indexOf(s);
                return (
                  <li key={i} data-i={i}>
                    <button
                      type="button"
                      onClick={() => onSeek(s.start)}
                      className={cn(
                        "flex w-full gap-2.5 rounded-lg px-2 py-1.5 text-left text-[12.5px] leading-snug transition hover:bg-white/5",
                        i === current ? "bg-accent/10 text-fg" : "text-fg/75",
                      )}
                    >
                      <span className={cn("w-11 shrink-0 pt-px text-[11px] font-semibold tabular-nums", i === current ? "text-accent" : "text-muted")}>
                        {fmtTime(s.start)}
                      </span>
                      <span>{s.text}</span>
                    </button>
                  </li>
                );
              })}
              {!shown.length && <li className="py-6 text-center text-xs text-muted">Sin coincidencias.</li>}
            </ol>
          </div>
        </>
      ) : (
        <EmptyState
          compact
          icon={<Captions />}
          title="Transcripción no disponible todavía"
          description="Sin transcripción la IA no puede decir qué explica el creador (no inventa). Impórtala desde YouTube en unos segundos."
          action={
            <Button size="sm" variant="primary" onClick={() => setOpen(true)} disabled={loading}>
              <FileUp /> Importar transcripción
            </Button>
          }
        />
      )}
      <ImportTranscriptDialog open={open} onOpenChange={setOpen} video={video} onSaved={onChange} />
    </GlassPanel>
  );
}
