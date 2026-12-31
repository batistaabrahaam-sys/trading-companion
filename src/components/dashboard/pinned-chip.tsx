"use client";

import { useState } from "react";
import { Check, ListChecks, Pin, Plus, StickyNote, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { isDoneOn, isSuspended, sortTasks, useCollection, useToday } from "@/lib/store/hooks";
import { PINNED_MAX } from "@/lib/appearance";
import { noteTitle } from "@/lib/notes/reminders";
import { matches } from "@/lib/text";
import type { Pinned } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Next to the clock of Inicio: a "+" to leave one important thing in sight, and that thing once it is chosen. */
export function PinnedChip() {
  const pinned = useAppStore((s) => s.settings.pinned);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const { setSettings, toggleTask } = useAppStore.getState();
  const tasks = useCollection("tasks");
  const notes = useCollection("notes");
  const today = useToday();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (!today) return null;

  const task = pinned?.type === "task" ? tasks.find((t) => t.id === pinned.id) : undefined;
  const note = pinned?.type === "note" ? notes.find((n) => n.id === pinned.id) : undefined;
  // what was pinned may have been deleted
  const label = pinned?.type === "text" ? pinned.text : (task?.title ?? (note && noteTitle(note.content)));
  const done = !!task && isDoneOn(task, today, weekStartsOn);
  const Icon = task ? ListChecks : note ? StickyNote : Pin;

  const change = (v: boolean) => {
    setOpen(v);
    setText("");
  };
  const pin = (p: Pinned | null) => {
    setSettings({ pinned: p });
    change(false);
  };
  const choices = [
    ...sortTasks(tasks.filter((t) => !isSuspended(t) && !isDoneOn(t, today, weekStartsOn)), today, weekStartsOn).map((t) => ({ type: "task" as const, id: t.id, title: t.title })),
    ...[...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((n) => ({ type: "note" as const, id: n.id, title: noteTitle(n.content) })),
  ].filter((c) => c.title && matches(c.title, text) && c.id !== (task ?? note)?.id);

  return (
    <>
      <button
        type="button"
        data-testid="pinned"
        onClick={() => setOpen(true)}
        aria-label={label ? `Fijado: ${label}` : "Fijar algo importante"}
        title={label ?? "Fijar algo importante"}
        className={cn("glass flex h-11 min-w-0 items-center gap-2.5 !rounded-2xl text-sm", label ? "max-w-72 px-4" : "w-11 shrink-0 justify-center text-muted hover:text-fg")}
      >
        {label ? (
          <>
            <Icon className="size-4 shrink-0 text-accent" />
            <span className={cn("truncate font-medium", done && "text-muted line-through")}>{label}</span>
          </>
        ) : (
          <Plus className="size-4" />
        )}
      </button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent title="Lo importante, a la vista" description="Se queda arriba en Inicio, junto a la hora, hasta que lo quites.">
          {label && (
            <div className="mb-4 rounded-2xl border border-accent/30 bg-accent/8 p-3.5">
              <p className={cn("text-sm font-medium break-words", done && "text-muted line-through")}>{label}</p>
              <div className="mt-3 flex gap-2">
                {task && (
                  <Button size="sm" onClick={() => toggleTask(task.id, today)}>
                    <Check /> {done ? "Marcar pendiente" : "Marcar hecha"}
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => pin(null)}>
                  <Trash2 /> Quitar de Inicio
                </Button>
              </div>
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) pin({ type: "text", text });
            }}
          >
            <Input value={text} maxLength={PINNED_MAX} onChange={(e) => setText(e.target.value)} placeholder={label ? "Cambiarlo por otra cosa" : "Escribe lo que no quieres olvidar"} aria-label="Texto para fijar" className="min-w-0 flex-1" />
            <Button type="submit" variant="primary" disabled={!text.trim()}>
              Fijar
            </Button>
          </form>
          {choices.length > 0 && (
            <>
              <p className="mt-5 mb-1.5 text-xs text-muted">O elige una tarea o una nota</p>
              <ul className="-mx-2">
                {choices.slice(0, 30).map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => pin({ type: c.type, id: c.id })} className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2.5 text-left text-sm hover:bg-white/5">
                      {c.type === "task" ? <ListChecks className="size-4 shrink-0 text-accent" /> : <StickyNote className="size-4 shrink-0 text-gold" />}
                      <span className="truncate">{c.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
