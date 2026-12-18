"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select, Field } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { CATALOG } from "@/lib/gym/catalog";
import { createGoal } from "@/lib/gym/actions";
import type { GymGoalKind } from "@/types/domain";

const KINDS: { value: GymGoalKind; label: string; unit: string; hint: string }[] = [
  { value: "weekly-workouts", label: "Entrenamientos por semana", unit: "entrenamientos", hint: "La constancia es la base del progreso." },
  { value: "exercise-reps", label: "Repeticiones en un ejercicio", unit: "reps en una serie", hint: "Ideal para calistenia: dominadas, flexiones…" },
  { value: "exercise-weight", label: "Peso de trabajo en un ejercicio", unit: "kg con buena técnica", hint: "Peso para series de trabajo, no un máximo. Solo cuenta con técnica 3/5 o más." },
  { value: "technique", label: "Técnica media en un ejercicio", unit: "sobre 5", hint: "Media de técnica de tus últimas 5 sesiones." },
  { value: "custom", label: "Objetivo libre", unit: "", hint: "Lo marcas tú cuando lo consigas." },
];

export function GoalDialog({ open, onOpenChange, exercises }: { open: boolean; onOpenChange: (v: boolean) => void; exercises: string[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent title="Nuevo objetivo" description="Objetivos personales: se miden con tus propios registros.">
          <GoalForm onDone={() => onOpenChange(false)} exercises={exercises} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function GoalForm({ onDone, exercises }: { onDone: () => void; exercises: string[] }) {
  const [kind, setKind] = useState<GymGoalKind>("weekly-workouts");
  const [exercise, setExercise] = useState("");
  const [target, setTarget] = useState("3");
  const [title, setTitle] = useState("");
  const meta = KINDS.find((k) => k.value === kind)!;
  const needsEx = kind === "exercise-reps" || kind === "exercise-weight" || kind === "technique";
  const t = Number(target.replace(",", "."));
  const max = kind === "technique" ? 5 : kind === "weekly-workouts" ? 7 : 1000;
  const valid = kind === "custom" ? !!title.trim() : Number.isFinite(t) && t > 0 && t <= max && (!needsEx || !!exercise.trim());
  const auto = () => {
    switch (kind) {
      case "weekly-workouts":
        return `Entrenar ${t} días por semana`;
      case "exercise-reps":
        return `${t} reps de ${exercise.trim()}`;
      case "exercise-weight":
        return `${exercise.trim()} con ${t} kg y buena técnica`;
      case "technique":
        return `Técnica ${t}/5 en ${exercise.trim()}`;
      default:
        return title.trim();
    }
  };
  const options = [...new Set([...exercises, ...CATALOG.map((c) => c.name)])];
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        createGoal({ kind, title: title.trim() || auto(), exercise: needsEx ? exercise.trim() : null, target: kind === "custom" ? 1 : t });
        toast.success("Objetivo creado");
        onDone();
      }}
    >
      <Field label="Tipo">
        <Select
          value={kind}
          onChange={(e) => {
            const k = e.target.value as GymGoalKind;
            setKind(k);
            setTarget(k === "weekly-workouts" ? "3" : k === "technique" ? "4" : k === "custom" ? "1" : "");
          }}
        >
          {KINDS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </Select>
      </Field>
      <p className="text-[11px] text-muted">{meta.hint}</p>
      {needsEx && (
        <Field label="Ejercicio">
          <Input list="goal-ex" value={exercise} onChange={(e) => setExercise(e.target.value)} placeholder="Ej. Dominadas" maxLength={80} />
          <datalist id="goal-ex">
            {options.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </Field>
      )}
      {kind !== "custom" && (
        <Field label={`Meta (${meta.unit})`}>
          <Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={!valid} />
        </Field>
      )}
      <Field label={kind === "custom" ? "Objetivo" : "Nombre (opcional)"}>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder={kind === "custom" ? "Ej. Aprender a hacer el pino" : valid ? auto() : ""} />
      </Field>
      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" disabled={!valid}>
          Crear objetivo
        </Button>
      </div>
    </form>
  );
}
