"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, Hash, Pencil, Search, StickyNote, Trash2, Send } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated } from "@/lib/store/hooks";
import { parseTags, matches } from "@/lib/text";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { requestNotificationPermission } from "@/lib/notifications/engine";
import { MAX_EVERY, REPEAT_OPTIONS, describeReminder, fromLocalInput, toLocalInput } from "@/lib/notes/reminders";
import { cn } from "@/lib/utils";
import type { Note, NoteReminder } from "@/types/domain";

const fmt = (iso: string) => new Intl.DateTimeFormat("es", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** In an hour, rounded to the next 5 minutes: a sensible first reminder time. */
function defaultReminderAt() {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 5) * 5);
  return d.toISOString();
}

function NoteEditor({ note, onDone, focusReminder }: { note: Note; onDone: () => void; focusReminder?: boolean }) {
  const [text, setText] = useState(note.content);
  const [remind, setRemind] = useState(!!note.reminder || !!focusReminder);
  const [when, setWhen] = useState(() => toLocalInput(note.reminder?.at ?? defaultReminderAt()));
  const [openedAt] = useState(() => Date.now());
  const [repeat, setRepeat] = useState<NoteReminder["repeat"]>(note.reminder?.repeat ?? "once");
  const [every, setEvery] = useState(String(note.reminder?.every ?? 1));
  const notificationsOn = useAppStore((s) => s.settings.notifications);
  const update = useAppStore((s) => s.update);
  const setSettings = useAppStore((s) => s.setSettings);
  const at = fromLocalInput(when);
  const n = Math.floor(Number(every));
  const validReminder = !remind || (!!at && (repeat === "once" || (n >= 1 && n <= MAX_EVERY)));
  const inPast = remind && repeat === "once" && !!at && new Date(at).getTime() <= openedAt;
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const { content, tags } = parseTags(text);
        if (!content || !validReminder || inPast) return;
        const reminder: NoteReminder | null = remind && at ? { at, repeat, every: repeat === "once" ? 1 : n } : null;
        update("notes", note.id, { content, tags, reminder });
        if (reminder && !notificationsOn) {
          // reminders need notifications on: ask once, here, where it makes sense
          const p = await requestNotificationPermission();
          if (p === "granted") setSettings({ notifications: true });
        }
        toast.success(reminder ? `Te lo recordaré: ${describeReminder(reminder)}` : "Nota actualizada");
        onDone();
      }}
    >
      <Textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-40" autoFocus={!focusReminder} />
      <p className="text-[11px] text-muted">Las #etiquetas se detectan automáticamente.</p>
      <div className="glass-inset space-y-3 rounded-2xl p-3">
        <label className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-medium">
            <Bell className="size-4 text-accent" /> Recordarme esta nota
          </span>
          <Switch checked={remind} onCheckedChange={setRemind} aria-label="Recordarme esta nota" />
        </label>
        {remind && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={repeat === "once" ? "Cuándo" : "Primera vez"}>
              <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required data-testid="note-remind-at" />
            </Field>
            <Field label="Repetir">
              <Select value={repeat} onChange={(e) => setRepeat(e.target.value as NoteReminder["repeat"])} aria-label="Repetir">
                {REPEAT_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </Field>
            {repeat !== "once" && (
              <Field label={`Cada cuántas ${REPEAT_OPTIONS.find((o) => o.value === repeat)!.unit[1]}`} hint={`De 1 a ${MAX_EVERY}`}>
                <Input type="number" inputMode="numeric" min={1} max={MAX_EVERY} value={every} onChange={(e) => setEvery(e.target.value)} required />
              </Field>
            )}
          </div>
        )}
        {remind && inPast && <p className="text-[11px] text-danger">Elige una fecha y hora futuras.</p>}
        {remind && !notificationsOn && <p className="text-[11px] text-muted">Al guardar te pediremos permiso para enviarte notificaciones.</p>}
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={!text.trim() || !validReminder || inPast}>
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
  const [editing, setEditing] = useState<{ note: Note; reminder?: boolean } | null>(null);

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
                    {n.reminder && (
                      <button onClick={() => setEditing({ note: n, reminder: true })} className="inline-flex items-center gap-1 text-[11px] text-accent" data-testid="note-reminder-chip">
                        <Bell className="size-3" /> {describeReminder(n.reminder)}
                      </button>
                    )}
                  </div>
                  <div className="flex shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                    {n.reminder ? (
                      <Button size="icon-sm" variant="ghost" aria-label="Quitar recordatorio" onClick={() => {
                        useAppStore.getState().update("notes", n.id, { reminder: null });
                        toast("Recordatorio quitado");
                      }}>
                        <BellOff />
                      </Button>
                    ) : (
                      <Button size="icon-sm" variant="ghost" aria-label="Recordarme" onClick={() => setEditing({ note: n, reminder: true })}>
                        <Bell />
                      </Button>
                    )}
                    <Button size="icon-sm" variant="ghost" aria-label="Editar" onClick={() => setEditing({ note: n })}>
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
          <DialogContent title={editing.reminder ? "Recordatorio de la nota" : "Editar nota"}>
            <NoteEditor note={editing.note} focusReminder={editing.reminder} onDone={() => setEditing(null)} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
