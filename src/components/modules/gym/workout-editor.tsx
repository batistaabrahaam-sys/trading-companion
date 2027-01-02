"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Copy, HeartPulse, Plus, Timer, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea, Field } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { CATALOG, ENTRY_GROUPS, INTENSITY_LABEL, MUSCLE_LABEL, TECHNIQUE_LABEL, catalogFind } from "@/lib/gym/catalog";
import { cleanEntries, newEntryId, saveWorkout } from "@/lib/gym/actions";
import { MIN_MINUTES, clearLive, minutesOf, patchLive, secondsLeft, useLive, type EntryDraft } from "@/lib/gym/live";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useAppStore } from "@/lib/store";
import { useNow } from "@/lib/store/hooks";
import { PhotoCheck } from "./photo-check";
import { formatDayKey } from "@/lib/time";
import { bestWeight, exKey, type GymStats } from "@/lib/gym/progress";
import type { GymExerciseEntry, GymWorkout, ISODate, MuscleGroup } from "@/types/domain";

/* Form values keep raw strings so inputs can be empty while typing. */
const toDraft = (e: GymExerciseEntry): EntryDraft => ({
  id: newEntryId(),
  name: e.name,
  muscle: e.muscle,
  calisthenics: e.calisthenics,
  sets: e.sets.map((s) => ({ reps: String(s.reps), weight: s.weightKg != null ? String(s.weightKg) : "" })),
  technique: e.technique,
  notes: e.notes,
  minutes: e.cardio?.minutes != null ? String(e.cardio.minutes) : "",
  distance: e.cardio?.distanceKm != null ? String(e.cardio.distanceKm) : "",
  intensity: e.cardio?.intensity ?? null,
});
const emptyEntry = (muscle: MuscleGroup = "chest"): EntryDraft => ({
  id: newEntryId(),
  name: "",
  muscle,
  calisthenics: false,
  sets: [{ reps: "", weight: "" }],
  technique: 3,
  notes: "",
  minutes: "",
  distance: "",
  intensity: null,
});
const orNull = (v: number) => (Number.isNaN(v) ? null : v);
const num = (v: string) => {
  const n = Number(v.replace(",", "."));
  return v.trim() && Number.isFinite(n) ? n : NaN;
};

/** What a new workout starts with. */
export const draftsOf = (w?: GymWorkout): EntryDraft[] => (w?.exercises.length ? w.exercises.map(toDraft) : [emptyEntry()]);

/** `workout`: one to edit. Without it, the one that is going on (see lib/gym/live.ts). */
export type EditorSeed = { workout?: GymWorkout } | null;

export function WorkoutEditor({ seed, onClose, stats }: { seed: EditorSeed; onClose: () => void; stats: GymStats }) {
  return (
    <Dialog open={!!seed} onOpenChange={(o) => !o && onClose()}>
      {seed && (
        <DialogContent title={seed.workout ? "Editar entrenamiento" : "Registrar entrenamiento"} description={seed.workout ? "Corrige lo que anotaste ese día." : "Anota mientras entrenas. Puedes cerrar y volver: no se pierde nada."} className="max-w-2xl">
          <EditorForm key={seed.workout?.id ?? "live"} workout={seed.workout} onClose={onClose} stats={stats} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function EditorForm({ workout, onClose, stats }: { workout?: GymWorkout; onClose: () => void; stats: GymStats }) {
  const live = useLive();
  const now = useNow(1000)?.getTime() ?? 0;
  const [title, setTitle] = useState(workout?.title ?? live?.title ?? "");
  const [duration, setDuration] = useState(workout ? String(workout.durationMin ?? "") : (live?.duration ?? ""));
  const [notes, setNotes] = useState(workout?.notes ?? live?.notes ?? "");
  const [entries, setEntries] = useState<EntryDraft[]>(() => (workout ? draftsOf(workout) : (live?.entries ?? draftsOf())));
  const [confirming, setConfirming] = useState(false);
  const date: ISODate | undefined = workout?.date ?? live?.date;
  const passed = live && now ? minutesOf(live, now) : 0;
  const wait = workout ? 0 : live && now ? secondsLeft(live, now) : MIN_MINUTES * 60;

  useEffect(() => {
    if (!workout) patchLive({ title, duration, notes, entries });
  }, [workout, title, duration, notes, entries]);

  const patch = (id: string, p: Partial<EntryDraft>) => setEntries((es) => es.map((e) => (e.id === id ? { ...e, ...p } : e)));

  const build = (): GymExerciseEntry[] =>
    cleanEntries(
      entries.map((e) => ({
        id: e.id,
        name: e.name,
        muscle: e.muscle,
        calisthenics: e.calisthenics,
        technique: e.technique,
        notes: e.notes,
        sets: e.sets.map((s) => ({ reps: num(s.reps), weightKg: orNull(num(s.weight)) })),
        cardio: e.muscle === "cardio" ? { minutes: orNull(num(e.minutes)), distanceKm: orNull(num(e.distance)), intensity: e.intensity } : null,
      })),
    );

  const save = () => {
    if (!date) return;
    const exercises = build();
    const typed = num(duration);
    const d = Number.isNaN(typed) || typed <= 0 ? null : Math.min(600, Math.round(typed));
    saveWorkout(
      {
        date,
        title: title.trim() || defaultTitle(exercises),
        notes,
        // never more than what really passed
        durationMin: workout ? d : Math.min(600, passed, d ?? passed),
        exercises,
      },
      workout?.id,
    );
    if (!workout) clearLive();
    toast.success(workout ? "Entrenamiento actualizado" : "Entrenamiento registrado");
    onClose();
  };

  if (confirming) return <PhotoCheck onBack={() => setConfirming(false)} onConfirmed={save} />;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!date || wait > 0) return;
        if (workout) return save();
        if (trainedOn(date)) {
          toast.error("Ya hay un entreno registrado ese día", { description: "Solo cuenta uno por día. Puedes editar el que ya tienes y descartar este." });
          return;
        }
        // the photo is checked with the account of the person
        if (isSupabaseConfigured) setConfirming(true);
        else save();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-[1fr_150px_120px]">
        <Field label="Título">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ej. Empuje · Pecho y tríceps" maxLength={80} />
        </Field>
        <Field label="Fecha">
          <Input value={date ? formatDayKey(date, { day: "numeric", month: "short", year: "numeric" }) : ""} disabled title="Un entreno se registra el mismo día" />
        </Field>
        <Field label="Duración (min)">
          <Input inputMode="numeric" value={duration} onChange={(e) => setDuration(e.target.value)} placeholder={workout ? "Opcional" : String(passed)} />
        </Field>
      </div>

      {!workout && (
        <p className="flex items-center gap-2.5 rounded-xl border border-[rgb(var(--emerald)/0.3)] bg-[rgb(var(--emerald)/0.08)] px-3 py-2.5 text-xs" data-testid="live-clock">
          <Timer className="size-4 shrink-0 text-[rgb(var(--emerald))]" />
          <span>{wait > 0 ? `Entreno en curso. Podrás guardarlo cuando pasen ${MIN_MINUTES} minutos.` : `Llevas ${passed} minutos entrenando. Guárdalo cuando termines.`} Al final te pediremos una foto del gimnasio.</span>
        </p>
      )}

      <ol className="space-y-3">
        {entries.map((e, i) => (
          <EntryCard
            key={e.id}
            n={i + 1}
            entry={e}
            stats={stats}
            onChange={(p) => patch(e.id, p)}
            onRemove={entries.length > 1 ? () => setEntries((es) => es.filter((x) => x.id !== e.id)) : undefined}
          />
        ))}
      </ol>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={() => setEntries((es) => [...es, emptyEntry(es.findLast((x) => x.muscle !== "cardio")?.muscle)])}>
          <Plus /> Añadir ejercicio
        </Button>
        <Button type="button" variant="outline" onClick={() => setEntries((es) => [...es, emptyEntry("cardio")])}>
          <HeartPulse /> Añadir cardio
        </Button>
      </div>

      <Field label="Notas del entrenamiento">
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={1000} placeholder="Sensaciones, descanso, qué mejorar la próxima vez…" />
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-3">
        <p className="min-w-0 flex-1 basis-48 text-[11px] text-muted">Ningún campo es obligatorio. Progresa poco a poco: Gym Zone nunca premia intentos de máximo.</p>
        <div className="ml-auto flex gap-2">
          {workout ? (
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
          ) : (
            <Button
              variant="ghost"
              onClick={() => {
                clearLive();
                onClose();
                toast("Entreno descartado");
              }}
            >
              Descartar
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={wait > 0} className="tabular-nums">
            {wait > 0 ? `Guardar en ${Math.floor(wait / 60)}:${String(wait % 60).padStart(2, "0")}` : "Guardar"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** One workout per day. */
export const trainedOn = (day: ISODate) => Object.values(useAppStore.getState().gymWorkouts).some((w) => w.date === day && !w.deletedAt);

function defaultTitle(es: GymExerciseEntry[]) {
  const groups = [...new Set(es.map((e) => MUSCLE_LABEL[e.muscle]))];
  return groups.slice(0, 3).join(" · ") || "Entrenamiento";
}

function EntryCard({
  n,
  entry,
  stats,
  onChange,
  onRemove,
}: {
  n: number;
  entry: EntryDraft;
  stats: GymStats;
  onChange: (p: Partial<EntryDraft>) => void;
  onRemove?: () => void;
}) {
  const listId = `ex-${entry.id}`;
  const isCardio = entry.muscle === "cardio";
  const suggestions = useMemo(() => {
    const own = [...stats.exerciseHistory.values()].filter((h) => h.muscle === entry.muscle).map((h) => h.name);
    const cat = CATALOG.filter((c) => c.muscle === entry.muscle).map((c) => c.name);
    return [...new Set([...own, ...cat])];
  }, [stats, entry.muscle]);
  const prev = stats.exerciseHistory.get(exKey(entry.name))?.sessions.at(-1);
  const prevBest = Math.max(0, ...(stats.exerciseHistory.get(exKey(entry.name))?.sessions.map((s) => s.bestWeight) ?? [0]));
  const draftBest = bestWeight({ sets: entry.sets.map((s) => ({ reps: 1, weightKg: Number.isNaN(num(s.weight)) ? null : num(s.weight) })) } as GymExerciseEntry);
  const bigJump = prevBest > 0 && draftBest > prevBest * 1.1;

  return (
    <li className="glass-inset space-y-3 rounded-2xl p-3">
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[rgb(var(--emerald)/0.15)] text-[11px] font-semibold text-[rgb(var(--emerald))]">{n}</span>
        <Select value={entry.muscle} onChange={(e) => onChange({ muscle: e.target.value as MuscleGroup })} aria-label={`Grupo muscular del ejercicio ${n}`} className="h-9 w-36 flex-1 sm:flex-none">
          {ENTRY_GROUPS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </Select>
        <Input
          list={listId}
          value={entry.name}
          onChange={(e) => {
            const name = e.target.value;
            const c = catalogFind(name);
            onChange(c ? { name, muscle: c.muscle, calisthenics: c.calisthenics } : { name });
          }}
          placeholder={isCardio ? "Actividad (ej. Correr)" : "Ejercicio (ej. Dominadas)"}
          aria-label={`Nombre del ejercicio ${n}`}
          className="order-last h-9 w-full min-w-0 sm:order-none sm:w-auto sm:flex-1"
          maxLength={80}
        />
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        {onRemove && (
          <button type="button" onClick={onRemove} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-danger" aria-label={`Quitar ejercicio ${n}`}>
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      {isCardio ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Minutos">
              <Input inputMode="numeric" value={entry.minutes} onChange={(e) => onChange({ minutes: e.target.value })} placeholder="Opcional" aria-label={`Minutos de cardio del ejercicio ${n}`} className="h-9" />
            </Field>
            <Field label="Distancia (km)">
              <Input inputMode="decimal" value={entry.distance} onChange={(e) => onChange({ distance: e.target.value })} placeholder="Opcional" aria-label={`Distancia del ejercicio ${n}`} className="h-9" />
            </Field>
          </div>
          <div>
            <p className="mb-1.5 text-xs text-muted">Intensidad (opcional)</p>
            <div role="radiogroup" aria-label={`Intensidad del ejercicio ${n}`} className="grid grid-cols-3 gap-1.5">
              {([1, 2, 3] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={entry.intensity === t}
                  onClick={() => onChange({ intensity: entry.intensity === t ? null : t })}
                  className={cn(
                    "h-8 rounded-lg border text-xs font-semibold transition-colors",
                    entry.intensity === t ? "border-[rgb(var(--emerald)/0.6)] bg-[rgb(var(--emerald)/0.15)] text-[rgb(var(--emerald))]" : "border-white/8 text-muted hover:text-fg",
                  )}
                >
                  {INTENSITY_LABEL[t]}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
      <label className="flex items-center gap-2 text-xs text-muted">
        <input type="checkbox" checked={entry.calisthenics} onChange={(e) => onChange({ calisthenics: e.target.checked })} className="accent-[rgb(var(--emerald))]" />
        Calistenia / peso corporal
      </label>

      {prev && (
        <p className="text-[11px] text-muted">
          Última vez ({prev.date}): {prev.sets} series · {prev.reps} reps{prev.bestWeight > 0 && ` · hasta ${prev.bestWeight} kg`} · técnica {prev.technique}/5
        </p>
      )}

      <div className="space-y-1.5">
        <div className="grid grid-cols-[2.5rem_1fr_1fr_2rem] gap-2 px-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
          <span>Serie</span>
          <span>Reps</span>
          <span>Peso (kg)</span>
          <span />
        </div>
        {entry.sets.map((s, i) => (
          <div key={i} className="grid grid-cols-[2.5rem_1fr_1fr_2rem] items-center gap-2">
            <span className="text-center text-xs text-muted tabular-nums">{i + 1}</span>
            <Input
              inputMode="numeric"
              value={s.reps}
              onChange={(e) => onChange({ sets: entry.sets.map((x, k) => (k === i ? { ...x, reps: e.target.value } : x)) })}
              aria-label={`Repeticiones serie ${i + 1} del ejercicio ${n}`}
              className="h-9"
              placeholder="10"
            />
            <Input
              inputMode="decimal"
              value={s.weight}
              onChange={(e) => onChange({ sets: entry.sets.map((x, k) => (k === i ? { ...x, weight: e.target.value } : x)) })}
              aria-label={`Peso serie ${i + 1} del ejercicio ${n}`}
              className="h-9"
              placeholder={entry.calisthenics ? "—" : "0"}
            />
            <button
              type="button"
              disabled={entry.sets.length === 1}
              onClick={() => onChange({ sets: entry.sets.filter((_, k) => k !== i) })}
              className="grid size-8 place-items-center rounded-lg text-muted hover:text-fg disabled:opacity-30"
              aria-label={`Quitar serie ${i + 1}`}
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        <div className="flex gap-2 pt-1">
          <Button size="sm" variant="ghost" onClick={() => onChange({ sets: [...entry.sets, { ...(entry.sets.at(-1) ?? { reps: "", weight: "" }) }] })}>
            <Copy /> Repetir serie
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onChange({ sets: [...entry.sets, { reps: "", weight: "" }] })}>
            <Plus /> Serie vacía
          </Button>
        </div>
      </div>

      {bigJump && (
        <p role="note" className="flex items-start gap-2 rounded-xl border border-[rgb(var(--orange)/0.3)] bg-[rgb(var(--orange)/0.08)] px-3 py-2 text-[11px] text-fg/90">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-[rgb(var(--orange))]" />
          Es más de un 10% sobre tu mejor peso registrado ({prevBest} kg). Sube de forma gradual y mantén la técnica: no hace falta buscar tu máximo.
        </p>
      )}

      <div>
        <p className="mb-1.5 text-xs text-muted">
          Técnica y control: <span className="font-medium text-fg">{TECHNIQUE_LABEL[entry.technique]}</span>
        </p>
        <div role="radiogroup" aria-label={`Técnica del ejercicio ${n}`} className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={entry.technique === t}
              aria-label={`${t}: ${TECHNIQUE_LABEL[t]}`}
              onClick={() => onChange({ technique: t })}
              className={cn(
                "h-8 rounded-lg border text-xs font-semibold transition-colors",
                entry.technique === t ? "border-[rgb(var(--emerald)/0.6)] bg-[rgb(var(--emerald)/0.15)] text-[rgb(var(--emerald))]" : "border-white/8 text-muted hover:text-fg",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
        </>
      )}
      <Input value={entry.notes} onChange={(e) => onChange({ notes: e.target.value })} placeholder="Notas del ejercicio (opcional)" aria-label={`Notas del ejercicio ${n}`} className="h-9" maxLength={500} />
    </li>
  );
}
