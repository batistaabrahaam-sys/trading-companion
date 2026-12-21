"use client";

import { useState } from "react";
import type { Priority, Recurrence, Task } from "@/types/domain";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { TASK_CATEGORIES } from "@/lib/presets";
import { WEEKDAYS_SHORT } from "@/lib/time";
import { MAX_TARGET, isWeekly, preferredDay } from "@/lib/store/task-logic";
import { cn } from "@/lib/utils";

export type TaskDraft = Pick<Task, "title" | "priority" | "category" | "scope" | "dueDate" | "recurrence"> & { target: number; notes: string };

export const NOTES_MAX = 1000;

/** Draft of an existing task (older tasks have no counter or notes). */
export const draftOf = (t: Task): TaskDraft => {
  const pref = preferredDay(t);
  return {
  title: t.title,
  priority: t.priority,
  category: t.category,
  scope: t.scope,
  dueDate: t.dueDate,
  recurrence: isWeekly(t) ? { type: "weekly", days: pref == null ? [] : [pref] } : t.recurrence,
  target: Math.max(1, t.target ?? 1),
  notes: t.notes ?? "",
  };
};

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
  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const cats = Array.from(new Set([...TASK_CATEGORIES, ...categories]));
  // "once" = una vez por semana; stored as a weekly recurrence with no day (or only a preferred one)
  const [repeat, setRepeat] = useState<Recurrence["type"] | "once">(() =>
    initial.recurrence.type === "weekly" && initial.recurrence.days.length <= 1 ? "once" : initial.recurrence.type,
  );
  const weeklyDays = d.recurrence.type === "weekly" ? d.recurrence.days : [];

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!d.title.trim()) return;
        const target = Math.min(MAX_TARGET, Math.max(1, Math.floor(Number(d.target) || 1)));
        // the scope only means something for one-off tasks; for the rest it follows the repetition
        const scope = repeat === "none" ? d.scope : repeat === "once" ? "weekly" : "daily";
        onSubmit({ ...d, scope, title: d.title.trim(), category: d.category.trim() || "General", target, notes: d.notes.trim().slice(0, NOTES_MAX) });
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
      <div className={cn("grid gap-3", repeat === "none" && "grid-cols-2")}>
        <Field label="Categoría">
          <Input list="task-cats" value={d.category} onChange={(e) => set("category", e.target.value)} />
          <datalist id="task-cats">
            {cats.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </Field>
        {repeat === "none" && (
          <Field label="Ámbito">
            <Select value={d.scope} onChange={(e) => set("scope", e.target.value as TaskDraft["scope"])}>
              <option value="daily">Diaria</option>
              <option value="weekly">Semanal</option>
            </Select>
          </Field>
        )}
      </div>
      <Field label="Repetición">
        <Select
          value={repeat}
          data-testid="task-repeat"
          onChange={(e) => {
            const t = e.target.value as typeof repeat;
            setRepeat(t);
            set("recurrence", t === "once" ? { type: "weekly", days: [] } : t === "weekly" ? { type: "weekly", days: [1, 3, 5] } : ({ type: t } as Recurrence));
          }}
        >
          <option value="none">No se repite</option>
          <option value="daily">Cada día</option>
          <option value="weekdays">Lunes a viernes</option>
          <option value="once">Una vez por semana (hábito semanal)</option>
          <option value="weekly">Varios días de la semana</option>
        </Select>
      </Field>
      {repeat === "once" && <p className="-mt-2 text-[11px] text-muted">La marcas una sola vez cada semana, el día que quieras. Si eliges un día, aparece en tus tareas desde ese día.</p>}
      {repeat === "weekly" && weeklyDays.length === 1 && <p className="-mt-2 text-[11px] text-muted">Con un solo día se guarda como «Una vez por semana».</p>}
      {(repeat === "weekly" || repeat === "once") && (
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
            const on = weeklyDays.includes(wd);
            return (
              <button
                type="button"
                key={wd}
                aria-pressed={on}
                onClick={() => set("recurrence", { type: "weekly", days: on ? weeklyDays.filter((x) => x !== wd) : repeat === "once" ? [wd] : [...weeklyDays, wd] })}
                className={cn("size-9 rounded-xl border text-xs font-semibold", on ? "border-accent/50 bg-accent/15 text-accent" : "border-white/10 text-muted")}
              >
                {WEEKDAYS_SHORT[wd]}
              </button>
            );
          })}
        </div>
      )}
      {repeat === "none" && (
        <DueDateField value={d.dueDate} onChange={(v) => set("dueDate", v)} />
      )}
      <Field label="Veces" hint={repeat === "none" ? "Cuántas veces hay que hacerla para completarla. 1 = tarea normal" : repeat === "once" ? "Cuántas veces hay que hacerla cada semana. 1 = tarea normal" : "Cuántas veces hay que hacerla cada día. 1 = tarea normal"}>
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
        <Button type="submit" variant="primary" disabled={!d.title.trim() || (repeat === "weekly" && !weeklyDays.length)}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** "2026-12-24" -> "24/12/2026" */
const isoToText = (iso: string | null) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");

/** "24122026" -> "24/12/2026" while typing */
const maskDate = (digits: string) => [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join("/");

/** 8 digits DDMMAAAA -> ISO date, or null when incomplete or not a real day */
function digitsToIso(digits: string): string | null {
  if (digits.length !== 8) return null;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  const dt = new Date(year, month - 1, day);
  if (year < 1900 || dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) return null;
  return `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}

/**
 * Due date typed with the number keyboard (DD/MM/AAAA). A native date picker was used before,
 * but iOS Safari gives no reliable way to clear it: here, deleting the digits means "no date".
 */
function DueDateField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [text, setText] = useState(() => isoToText(value));
  const digits = text.replace(/\D/g, "");
  const invalid = digits.length > 0 && !digitsToIso(digits);
  return (
    <Field label="Fecha límite" hint={invalid ? (digits.length < 8 ? "Fecha incompleta: escribe DD/MM/AAAA" : "Esa fecha no existe") : "Borra los números para dejarla sin fecha"}>
      <Input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/AAAA"
        maxLength={10}
        value={text}
        aria-invalid={invalid || undefined}
        aria-label="Fecha límite (DD/MM/AAAA)"
        data-testid="task-due-date"
        className={cn(invalid && "border-[rgb(var(--danger)/0.6)]")}
        onChange={(e) => {
          const next = e.target.value.replace(/\D/g, "").slice(0, 8);
          setText(maskDate(next));
          onChange(digitsToIso(next));
        }}
      />
    </Field>
  );
}
