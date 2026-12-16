"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRight, ListPlus, NotebookPen, Clock3, Crosshair } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday } from "@/lib/store/hooks";
import { parseTags } from "@/lib/text";
import { TASK_CATEGORIES } from "@/lib/presets";
import { TaskForm, emptyTask } from "@/components/modules/tasks/task-form";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const tile =
  "glass group flex h-[4.5rem] items-center gap-3 !rounded-2xl px-4 text-left text-[13px] font-medium leading-tight transition hover:border-accent/30 hover:bg-white/[0.06] [&>svg:first-child]:size-6 [&>svg:first-child]:shrink-0 [&>svg:first-child]:text-accent";

function Arrow() {
  return (
    <span className="ml-auto grid size-7 shrink-0 place-items-center rounded-full border border-white/10 text-muted transition group-hover:border-accent/40 group-hover:text-fg">
      <ArrowRight className="size-3.5" />
    </span>
  );
}

export function QuickActions() {
  const [dialog, setDialog] = useState<"task" | "note" | null>(null);
  const [note, setNote] = useState("");
  const router = useRouter();
  const create = useAppStore((s) => s.create);
  const tasks = useCollection("tasks");
  const today = useToday();
  const categories = Array.from(new Set([...TASK_CATEGORIES, ...tasks.map((t) => t.category)])).sort();

  const saveNote = () => {
    if (!note.trim()) return;
    const { content, tags } = parseTags(note);
    create("notes", { content, tags });
    setNote("");
    setDialog(null);
    toast.success("Nota guardada", { action: { label: "Ver notas", onClick: () => router.push("/app/notes") } });
  };

  return (
    <section aria-label="Acciones rápidas" data-tour="quick-actions">
      <h2 className="mb-3 flex items-center gap-2 font-display text-[15px] font-semibold">Acciones rápidas</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button type="button" className={tile} onClick={() => setDialog("task")} aria-label="Crear nueva tarea">
          <ListPlus />
          <span>
            Nueva
            <br />
            tarea
          </span>
          <Arrow />
        </button>
        <button type="button" className={tile} onClick={() => setDialog("note")} aria-label="Crear nota rápida">
          <NotebookPen />
          <span>
            Nota
            <br />
            rápida
          </span>
          <Arrow />
        </button>
        <Link href="/app/sessions" className={tile} aria-label="Planificar sesión">
          <Clock3 />
          <span>
            Planificar
            <br />
            sesión
          </span>
          <Arrow />
        </Link>
        <Link href="/app/focus" className={tile} aria-label="Abrir Focus Mode">
          <Crosshair />
          <span>
            Focus
            <br />
            Mode
          </span>
          <Arrow />
        </Link>
      </div>

      <Dialog open={dialog === "task"} onOpenChange={(o) => !o && setDialog(null)}>
        {dialog === "task" && (
          <DialogContent title="Nueva tarea" description="Se añade a tu Task Manager.">
            <TaskForm
              initial={emptyTask(today)}
              categories={categories}
              submitLabel="Crear tarea"
              onSubmit={(d) => {
                create("tasks", { ...d, completedAt: null, completions: [] });
                setDialog(null);
                toast.success("Tarea creada");
              }}
            />
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={dialog === "note"} onOpenChange={(o) => !o && setDialog(null)}>
        {dialog === "note" && (
          <DialogContent title="Nota rápida" description="Usa #etiquetas para organizarla.">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveNote();
              }}
              className="space-y-3"
            >
              <Textarea
                autoFocus
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => (e.metaKey || e.ctrlKey) && e.key === "Enter" && saveNote()}
                placeholder="Idea, observación o recordatorio… #macro"
                aria-label="Contenido de la nota"
              />
              <div className="flex justify-end">
                <Button type="submit" variant="primary" disabled={!note.trim()}>
                  Guardar nota
                </Button>
              </div>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
