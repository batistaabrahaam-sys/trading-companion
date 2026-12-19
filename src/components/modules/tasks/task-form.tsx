"use client";

import { useState } from "react";
import type { Priority, Recurrence, Task } from "@/types/domain";
import { Field, Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { TASK_CATEGORIES } from "@/lib/presets";
import { WEEKDAYS_SHORT } from "@/lib/time";
import { cn } from "@/lib/utils";

export type TaskDraft = Pick<Task, "title" | "priority" | "category" | "scope" | "dueDate" | "recurrence">;

export const emptyTask = (day: string | null): TaskDraft => ({
  title: "",
  priority: "medium",
  category: "General",
  scope: "daily",
  dueDate: day,
  recurrence: { type: "none" },
});

export function TaskForm({ initial, categories, onSubmit, submitLabel }: { initial: TaskDraft; categories: string[]; onSubmit: (d: TaskDraft) => void; submitLabel: string }) {
  const [d, setD] = useState<TaskDraft>(initial);
  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const cats = Array.from(new Set([...TASK_CATEGORIES, ...categories]));
  const rType = d.recurrence.type;
  const weeklyDays = d.recurrence.type === "weekly" ? d.recurrence.days : [];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (d.title.trim()) onSubmit({ ...d, title: d.title.trim(), category: d.category.trim() || "General" });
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
          <Input type="date" value={d.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} />
        </Field>
      )}
      <div className="flex justify-end pt-1">
        <Button type="submit" variant="primary" disabled={!d.title.trim() || (rType === "weekly" && !weeklyDays.length)}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
