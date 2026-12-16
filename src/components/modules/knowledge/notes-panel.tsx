"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, Check, Clock as ClockIcon, NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection } from "@/lib/store/hooks";
import { fmtTime } from "@/lib/knowledge/time";
import type { VideoItem } from "@/lib/knowledge/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { EmptyState, GlassPanel, PanelHeader } from "@/components/ui/panel";
import type { VideoNote } from "@/types/domain";
import { cn } from "@/lib/utils";
import { useDraft } from "./hooks";
import { useClock, type Clock } from "./player";

/** Inline editor that saves by itself (debounced) — no "save" button to forget. */
function NoteItem({ note, onSeek }: { note: VideoNote; onSeek: (sec: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(note.content);
  const [saved, setSaved] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const update = useAppStore((s) => s.update);

  const flush = (value: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (value.trim() !== note.content) update("videoNotes", note.id, { content: value.trim() });
    setSaved(true);
  };
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const remove = () => {
    useAppStore.getState().remove("videoNotes", note.id);
    toast(note.kind === "bookmark" ? "Marcador eliminado" : "Apunte eliminado", {
      action: {
        label: "Deshacer",
        onClick: () => useAppStore.getState().restore("videoNotes", note.id),
      },
    });
  };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      className="glass-inset group rounded-xl p-3"
    >
      <div className="mb-1.5 flex items-center gap-2">
        {note.timeSec != null ? (
          <button
            type="button"
            onClick={() => onSeek(note.timeSec!)}
            className="inline-flex items-center gap-1 rounded-md bg-accent/15 px-1.5 py-0.5 text-[11px] font-semibold text-accent tabular-nums hover:bg-accent/25"
            aria-label={`Ir al minuto ${fmtTime(note.timeSec)}`}
          >
            <ClockIcon className="size-3" /> {fmtTime(note.timeSec)}
          </button>
        ) : (
          <span className="text-[11px] text-muted">General</span>
        )}
        {note.kind === "bookmark" && (
          <span className="inline-flex items-center gap-1 text-[11px] text-orange">
            <Bookmark className="size-3" /> Marcador
          </span>
        )}
        <span className="ml-auto flex items-center gap-0.5 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          {!editing && (
            <Button size="icon-sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(true)}>
              <Pencil />
            </Button>
          )}
          <Button size="icon-sm" variant="ghost" aria-label="Eliminar" onClick={remove}>
            <Trash2 />
          </Button>
        </span>
      </div>
      {editing ? (
        <div className="space-y-1.5">
          <Textarea
            value={text}
            autoFocus
            aria-label="Editar apunte"
            className="min-h-20 text-[13px]"
            onChange={(e) => {
              const v = e.target.value;
              setText(v);
              setSaved(false);
              if (timer.current) clearTimeout(timer.current);
              timer.current = setTimeout(() => flush(v), 700);
            }}
            onBlur={() => {
              flush(text);
              setEditing(false);
            }}
          />
          <p className="flex items-center gap-1 text-[10.5px] text-muted" aria-live="polite">
            {saved ? (
              <>
                <Check className="size-3 text-emerald" /> Guardado
              </>
            ) : (
              "Guardando…"
            )}
          </p>
        </div>
      ) : (
        <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-fg/90">
          {note.content || <span className="text-muted italic">Momento importante</span>}
        </p>
      )}
    </motion.li>
  );
}

export function NotesPanel({ video, clock, onSeek, className }: { video: VideoItem; clock: Clock; onSeek: (sec: number) => void; className?: string }) {
  const all = useCollection("videoNotes");
  const notes = useMemo(
    () => all.filter((n) => n.videoId === video.id).sort((a, b) => (a.timeSec ?? Infinity) - (b.timeSec ?? Infinity) || a.createdAt.localeCompare(b.createdAt)),
    [all, video.id],
  );
  const { time } = useClock(clock);
  const [draft, setDraft] = useDraft(`tc-video-note-draft:${video.id}`);
  const [withTime, setWithTime] = useState(true);

  const base = {
    videoId: video.id,
    channelId: video.channelId,
    videoTitle: video.title,
  };
  const save = () => {
    const content = draft.trim();
    if (!content) return;
    useAppStore.getState().create("videoNotes", {
      ...base,
      kind: "note",
      content,
      timeSec: withTime ? Math.floor(time) : null,
    });
    setDraft("");
    toast.success("Apunte guardado");
  };
  const bookmark = () => {
    useAppStore.getState().create("videoNotes", {
      ...base,
      kind: "bookmark",
      content: draft.trim(),
      timeSec: Math.floor(time),
    });
    setDraft("");
    toast.success(`Marcador en ${fmtTime(time)}`);
  };

  return (
    <GlassPanel className={cn("flex min-h-0 flex-col", className)} aria-label="Mis apuntes">
      <PanelHeader title="Mis apuntes" subtitle={`${notes.length} en este vídeo · se guardan solos`} icon={<NotebookPen />} />
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              save();
            }
          }}
          placeholder="Escribe un apunte… (Ctrl+Enter para guardar)"
          aria-label="Nuevo apunte"
          className="min-h-20 text-[13px]"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setWithTime((v) => !v)}
            aria-pressed={withTime}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs tabular-nums transition",
              withTime ? "border-accent/40 bg-accent/12 text-accent" : "border-white/10 text-muted",
            )}
            title="Guardar el minuto actual del vídeo con el apunte"
          >
            <ClockIcon className="size-3.5" /> {withTime ? `En ${fmtTime(time)}` : "Sin minuto"}
          </button>
          <Button size="sm" variant="outline" onClick={bookmark} title="Marcar este momento del vídeo">
            <Bookmark /> Marcador
          </Button>
          <Button size="sm" variant="primary" type="submit" disabled={!draft.trim()} className="ml-auto">
            <Plus /> Guardar apunte
          </Button>
        </div>
        {draft && <p className="text-[10.5px] text-muted">Borrador guardado en este dispositivo.</p>}
      </form>
      <div className="scrollbar-thin -mr-2 mt-3 min-h-0 flex-1 overflow-y-auto pr-2">
        {notes.length ? (
          <ul className="space-y-2">
            <AnimatePresence initial={false}>
              {notes.map((n) => (
                <NoteItem key={n.id} note={n} onSeek={onSeek} />
              ))}
            </AnimatePresence>
          </ul>
        ) : (
          <EmptyState
            compact
            icon={<NotebookPen />}
            title="Aún no hay apuntes"
            description="Escribe lo importante y guárdalo con el minuto exacto para volver a él."
          />
        )}
      </div>
    </GlassPanel>
  );
}
