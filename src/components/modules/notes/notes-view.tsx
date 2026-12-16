"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Hash, Pencil, Search, StickyNote, Trash2, Send } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated } from "@/lib/store/hooks";
import { parseTags, matches } from "@/lib/text";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Note } from "@/types/domain";

const fmt = (iso: string) => new Intl.DateTimeFormat("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

function NoteEditor({ note, onDone }: { note: Note; onDone: () => void }) {
  const [text, setText] = useState(note.content);
  const update = useAppStore((s) => s.update);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const { content, tags } = parseTags(text);
        if (!content) return;
        update("notes", note.id, { content, tags });
        toast.success("Nota actualizada");
        onDone();
      }}
    >
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-48" autoFocus />
      <p className="text-[11px] text-muted">Las #etiquetas se detectan automáticamente.</p>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={!text.trim()}>
          Guardar
        </Button>
      </div>
    </form>
  );
}

export function NotesView() {
  const hydrated = useHydrated();
  const notes = useCollection("notes");
  const { create, remove, restore } = useAppStore.getState();
  const [draft, setDraft] = useState("");
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [editing, setEditing] = useState<Note | null>(null);

  const tags = useMemo(() => {
    const m = new Map<string, number>();
    notes.forEach((n) => n.tags.forEach((t) => m.set(t, (m.get(t) ?? 0) + 1)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [notes]);

  if (!hydrated) return <PageSkeleton />;

  const list = notes
    .filter((n) => matches(n.content, q) && (!tag || n.tags.includes(tag)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const add = () => {
    const { content, tags } = parseTags(draft);
    if (!content) return;
    create("notes", { content, tags });
    setDraft("");
  };

  return (
    <div>
      <PageHeader eyebrow="Quick Notes" title="Notas rápidas" description="Captura sin fricción. Organiza con #etiquetas y encuentra todo con la búsqueda." />

      <GlassPanel className="mb-6">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) add();
          }}
          placeholder="¿Qué observaste? Usa #etiquetas · Ctrl/⌘+Enter para guardar"
          aria-label="Nueva nota"
          className="min-h-20 border-none bg-transparent px-1 shadow-none focus:shadow-none"
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[11px] text-muted">{parseTags(draft).tags.map((t) => `#${t}`).join(" ") || "Sin etiquetas"}</span>
          <Button variant="primary" size="sm" onClick={add} disabled={!draft.trim()}>
            <Send /> Guardar nota
          </Button>
        </div>
      </GlassPanel>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en notas…" className="pl-9" aria-label="Buscar notas" />
        </div>
        {tags.length > 0 && (
          <div className="scrollbar-none -mx-4 flex gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            <button onClick={() => setTag(null)} className={cn("h-8 shrink-0 rounded-full border px-3 text-xs", !tag ? "border-accent/40 bg-accent/10 text-accent" : "border-white/10 text-muted")}>
              Todas
            </button>
            {tags.map(([t, n]) => (
              <button key={t} onClick={() => setTag(tag === t ? null : t)} className={cn("inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-3 text-xs", tag === t ? "border-accent/40 bg-accent/10 text-accent" : "border-white/10 text-muted hover:text-fg")}>
                <Hash className="size-3" />
                {t} <span className="opacity-60">{n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {!notes.length ? (
        <GlassPanel>
          <EmptyState icon={<StickyNote />} title="Aún no hay notas" description="Escribe arriba tu primera observación." />
        </GlassPanel>
      ) : !list.length ? (
        <GlassPanel>
          <EmptyState compact icon={<Search />} title="Sin coincidencias" />
        </GlassPanel>
      ) : (
        <div className="columns-1 gap-3 md:columns-2 2xl:columns-3">
          <AnimatePresence initial={false}>
            {list.map((n) => (
              <motion.article key={n.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} className="glass group mb-3 break-inside-avoid p-4">
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{n.content}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap gap-1">
                    {n.tags.map((t) => (
                      <button key={t} onClick={() => setTag(t)} className="text-[11px] text-accent/90 hover:underline">
                        #{t}
                      </button>
                    ))}
                    <span className="text-[11px] text-muted">{fmt(n.updatedAt)}</span>
                  </div>
                  <div className="flex shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                    <Button size="icon-sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(n)}>
                      <Pencil />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Eliminar"
                      onClick={() => {
                        remove("notes", n.id);
                        toast("Nota eliminada", { action: { label: "Deshacer", onClick: () => restore("notes", n.id) } });
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent title="Editar nota">
            <NoteEditor note={editing} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
