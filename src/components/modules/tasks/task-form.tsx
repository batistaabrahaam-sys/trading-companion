"use client";

import { useState } from "react";
import type { Priority, Recurrence, Task } from "@/types/domain";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { TASK_CATEGORIES } from "@/lib/presets";
import { WEEKDAYS_SHORT } from "@/lib/time";
import { MAX_TARGET } from "@/lib/store/task-logic";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export type TaskDraft = Pick<Task, "title" | "priority" | "category" | "scope" | "dueDate" | "recurrence"> & { target: number; notes: string };

export const NOTES_MAX = 1000;

/** Draft of an existing task (older tasks have no counter or notes). */
export const draftOf = (t: Task): TaskDraft => ({
  title: t.title,
  priority: t.priority,
  category: t.category,
  scope: t.scope,
  dueDate: t.dueDate,
  recurrence: t.recurrence,
  target: Math.max(1, t.target ?? 1),
  notes: t.notes ?? "",
});

export const emptyTask = (day: string | null): TaskDraft => ({
  title: "",
  priority: "medium",
  category: "General",
  scope: "daily",
  dueDate: day,
  recurrence: { type: "none" },
  target: 1,
  notes: "",
});

export function TaskForm({ initial, categories, onSubmit, submitLabel }: { initial: TaskDraft; categories: string[]; onSubmit: (d: TaskDraft) => void; submitLabel: string }) {
  const [d, setD] = useState<TaskDraft>(initial);
  const [dateKey, setDateKey] = useState(0);
  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const cats = Array.from(new Set([...TASK_CATEGORIES, ...categories]));
  const rType = d.recurrence.type;
  const weeklyDays = d.recurrence.type === "weekly" ? d.recurrence.days : [];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!d.title.trim()) return;
        const target = Math.min(MAX_TARGET, Math.max(1, Math.floor(Number(d.target) || 1)));
        onSubmit({ ...d, title: d.title.trim(), category: d.category.trim() || "General", target, notes: d.notes.trim().slice(0, NOTES_MAX) });
      }}
    >
      <Field label="Tarea">
        <Input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Revisar niveles clave del día" autoFocus required />
      </Field>
      <Field group label="Prioridad">
        <Segmented<Priority>
          value={d.priority}
          onChange={(v) => set("priority", v)}
          options={[
            { value: "high", label: "Alta" },
            { value: "medium", label: "Media" },
            { value: "low", label: "Baja" },
          ]}
          className="w-full"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Categoría">
          <Input list="task-cats" value={d.category} onChange={(e) => set("category", e.target.value)} />
          <datalist id="task-cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        <Field label="Ámbito">
          <Select value={d.scope} onChange={(e) => set("scope", e.target.value as TaskDraft["scope"])}>
            <option value="daily">Diaria</option>
            <option value="weekly">Semanal</option>
          </Select>
        </Field>
      </div>
      <Field label="Repetición">
        <Select
          value={rType}
          onChange={(e) => {
            const t = e.target.value as Recurrence["type"];
            set("recurrence", t === "weekly" ? { type: "weekly", days: [1] } : ({ type: t } as Recurrence));
          }}
        >
          <option value="none">No se repite</option>
          <option value="daily">Cada día</option>
          <option value="weekdays">Lunes a viernes</option>
          <option value="weekly">Días concretos</option>
        </Select>
      </Field>
      {rType === "weekly" && (
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
            const on = weeklyDays.includes(wd);
            return (
              <button
                type="button"
                key={wd}
                aria-pressed={on}
                onClick={() => set("recurrence", { type: "weekly", days: on ? weeklyDays.filter((x) => x !== wd) : [...weeklyDays, wd] })}
                className={cn("size-9 rounded-xl border text-xs font-semibold", on ? "border-accent/50 bg-accent/15 text-accent" : "border-white/10 text-muted")}
              >
                {WEEKDAYS_SHORT[wd]}
              </button>
            );
          })}
        </div>
      )}
      {rType === "none" && (
        <Field label="Fecha límite" hint="Vacío = sin fecha">
          {/* phone date pickers (iOS Safari) have no way to clear the value: offer one */}
          <div className="relative">
            <Input key={dateKey} type="date" value={d.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} className={d.dueDate ? "pr-11" : undefined} />
            {d.dueDate ? (
              <button
                type="button"
                onClick={() => {
                  // iOS Safari keeps showing a controlled date input's old value after value="":
                  // close its picker and remount the input so it really renders empty.
                  (document.activeElement as HTMLElement | null)?.blur();
                  set("dueDate", null);
                  setDateKey((k) => k + 1);
                }}
                aria-label="Quitar fecha límite"
                title="Quitar fecha límite"
                className="absolute top-1/2 right-1.5 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-muted transition-colors hover:bg-white/20 hover:text-fg"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
        </Field>
      )}
      <Field label="Veces" hint={rType === "none" ? "Cuántas veces hay que hacerla para completarla. 1 = tarea normal" : "Cuántas veces hay que hacerla cada día. 1 = tarea normal"}>
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_TARGET}
          value={d.target || ""}
          placeholder="1"
          onChange={(e) => set("target", Math.min(MAX_TARGET, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
        />
      </Field>
      <Field label="Observaciones" hint="Opcional">
        <Textarea value={d.notes} onChange={(e) => set("notes", e.target.value.slice(0, NOTES_MAX))} rows={3} maxLength={NOTES_MAX} placeholder="Detalles, contexto o cómo te fue" />
      </Field>
      <div className="flex justify-end pt-1">
        <Button type="submit" variant="primary" disabled={!d.title.trim() || (rType === "weekly" && !weeklyDays.length)}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
