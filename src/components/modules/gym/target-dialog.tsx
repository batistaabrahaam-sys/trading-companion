"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useAppStore } from "@/lib/store";
import { gymMonthTarget } from "@/lib/appearance";
import type { GymGoal } from "@/types/domain";

/**
 * The user's own training goal: workouts per week and per month. It drives the
 * rings in Gym Zone and the Gym area of Mi progreso.
 */
export function TargetDialog({
  open,
  onOpenChange,
  weeklyGoal,
  daysInMonth,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** an existing "entrenamientos por semana" goal, kept in step with the weekly target */
  weeklyGoal: GymGoal | undefined;
  daysInMonth: number;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent
          title="Mi meta de entrenamientos"
          description="Tú decides cuánto entrenar. Cuenta en Gym Zone y en Mi progreso."
        >
          <TargetForm
            onDone={() => onOpenChange(false)}
            weeklyGoal={weeklyGoal}
            daysInMonth={daysInMonth}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

function TargetForm({
  onDone,
  weeklyGoal,
  daysInMonth,
}: {
  onDone: () => void;
  weeklyGoal: GymGoal | undefined;
  daysInMonth: number;
}) {
  const monthly = useAppStore((s) => s.settings.monthly);
  const setSettings = useAppStore((s) => s.setSettings);
  const update = useAppStore((s) => s.update);
  const [week, setWeek] = useState(
    String(weeklyGoal?.target ?? monthly.gymPerWeek),
  );
  const [month, setMonth] = useState(
    String(gymMonthTarget(monthly, daysInMonth)),
  );
  const w = Math.floor(Number(week));
  const m = Math.floor(Number(month));
  const valid = w >= 1 && w <= 7 && m >= 1 && m <= 31;
  const suggested = Math.max(1, Math.round((w * daysInMonth) / 7));

  return (
    <form
      className="space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        // a month goal equal to the weekly one spread over the month stays "derived",
        // so changing the weekly goal later moves it too
        setSettings({
          monthly: {
            ...monthly,
            gymPerWeek: w,
            gymPerMonth: m === suggested ? null : m,
          },
        });
        if (weeklyGoal && weeklyGoal.target !== w)
          update("gymGoals", weeklyGoal.id, {
            target: w,
            title: `Entrenar ${w} días por semana`,
          });
        toast.success("Meta guardada");
        onDone();
      }}
    >
      <Field label="Entrenamientos por semana" hint="De 1 a 7">
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={7}
          value={week}
          onChange={(e) => setWeek(e.target.value)}
          required
        />
      </Field>
      <Field label="Entrenamientos al mes" hint="De 1 a 31">
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={31}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          required
        />
      </Field>
      {w >= 1 && w <= 7 && m !== suggested ? (
        <button
          type="button"
          className="text-xs text-accent underline-offset-2 hover:underline"
          onClick={() => setMonth(String(suggested))}
        >
          Usar {suggested} al mes ({w} por semana)
        </button>
      ) : null}
      <div className="flex justify-end">
        <Button type="submit" variant="primary" disabled={!valid}>
          Guardar meta
        </Button>
      </div>
    </form>
  );
}
