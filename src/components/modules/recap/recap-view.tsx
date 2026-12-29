"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, NotebookPen, CheckCircle2, Circle, StickyNote, Save } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { createdDay, useCollection, useHydrated, useToday, tasksForDay, isDoneOn } from "@/lib/store/hooks";
import { addDaysKey, dayKey, formatDayKey, weekdayOfKey } from "@/lib/time";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState, GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Field, Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Recap } from "@/types/domain";

const MOODS = [
  { v: 1, label: "Muy mal", e: "😣" },
  { v: 2, label: "Mal", e: "😕" },
  { v: 3, label: "Neutral", e: "😐" },
  { v: 4, label: "Bien", e: "🙂" },
  { v: 5, label: "Excelente", e: "😄" },
] as const;

type Draft = Pick<Recap, "reflection" | "wins" | "lessons" | "mood">;

function RecapForm({ day: d, existing }: { day: string; existing: Recap | null }) {
  const { create, update } = useAppStore.getState();
  const [draft, setDraft] = useState<Draft>(
    existing ? { reflection: existing.reflection, wins: existing.wins, lessons: existing.lessons, mood: existing.mood } : { reflection: "", wins: "", lessons: "", mood: null },
  );
  const [dirty, setDirty] = useState(false);
  const save = () => {
    if (existing) update("recaps", existing.id, draft);
    else create("recaps", { date: d, ...draft });
    setDirty(false);
    toast.success("Recap guardado");
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((p) => ({ ...p, [k]: v }));
    setDirty(true);
  };
  return (
    <GlassPanel>
      <PanelHeader title="Reflexión" icon={<NotebookPen />} subtitle={existing ? "Guardado" : "Sin guardar"} />
      <div className="space-y-4">
        <Field label="¿Cómo te sentiste?">
          <div className="flex gap-2">
            {MOODS.map((m) => (
              <button
                type="button"
                key={m.v}
                onClick={() => set("mood", draft.mood === m.v ? null : m.v)}
                aria-pressed={draft.mood === m.v}
                aria-label={m.label}
                title={m.label}
                className={cn("grid size-11 place-items-center rounded-xl border text-xl transition", draft.mood === m.v ? "border-accent/50 bg-accent/12 scale-105" : "border-white/8 opacity-60 hover:opacity-100")}
              >
                {m.e}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Reflexión general">
          <Textarea value={draft.reflection} onChange={(e) => set("reflection", e.target.value)} placeholder="¿Seguiste tu plan? ¿Qué pasó en la sesión?" className="min-h-32" />
        </Field>
        <Field label="Lo que hice bien">
          <Textarea value={draft.wins} onChange={(e) => set("wins", e.target.value)} className="min-h-20" />
        </Field>
        <Field label="Lecciones / a mejorar">
          <Textarea value={draft.lessons} onChange={(e) => set("lessons", e.target.value)} className="min-h-20" />
        </Field>
        <div className="flex items-center justify-end gap-3">
          {dirty && <span className="text-xs text-orange">Cambios sin guardar</span>}
          <Button variant="primary" onClick={save} disabled={!dirty}>
            <Save /> Guardar recap
          </Button>
        </div>
      </div>
    </GlassPanel>
  );
}

export function RecapView() {
  const hydrated = useHydrated();
  const today = useToday();
  const [day, setDay] = useState<string | null>(null);
  const d = day ?? today;
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const tasks = useCollection("tasks");
  const notes = useCollection("notes");
  const goals = useCollection("goals");
  const sessions = useCollection("sessions");
  const recaps = useCollection("recaps");

  const existing = recaps.find((r) => r.date === d) ?? null;

  const history = useMemo(() => recaps.slice().sort((a, b) => b.date.localeCompare(a.date)), [recaps]);

  if (!hydrated || !d || !today) return <PageSkeleton />;

  const dayTasks = tasksForDay(tasks, d, tz, weekStartsOn).filter((t) => t.recurrence.type !== "none" || (t.completedAt ? dayKey(new Date(t.completedAt), tz) === d : createdDay(t, tz) <= d));
  const completed = dayTasks.filter((t) => isDoneOn(t, d, weekStartsOn));
  const pendingT = dayTasks.filter((t) => !isDoneOn(t, d, weekStartsOn));
  const dayNotes = notes.filter((n) => dayKey(new Date(n.createdAt), tz) === d);
  const dayGoals = goals.filter((g) => g.date === d);
  const wd = weekdayOfKey(d);
  const daySessions = sessions.filter((s) => s.days.includes(wd) && s.checklist.length);


  return (
    <div>
      <PageHeader
        eyebrow="Session Recap"
        title="Cierre del día"
        description="Lo que hiciste, lo que quedó pendiente y lo que aprendiste."
        actions={
          <div className="glass flex items-center gap-1 !rounded-xl p-1">
            <Button size="icon-sm" variant="ghost" aria-label="Día anterior" onClick={() => setDay(addDaysKey(d, -1))}>
              <ChevronLeft />
            </Button>
            <Input type="date" value={d} max={today} onChange={(e) => e.target.value && setDay(e.target.value)} className="h-8 w-[9.5rem] border-none bg-transparent text-xs shadow-none" aria-label="Fecha" />
            <Button size="icon-sm" variant="ghost" aria-label="Día siguiente" disabled={d >= today} onClick={() => setDay(addDaysKey(d, 1))}>
              <ChevronRight />
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.15fr]">
        <div className="space-y-4">
          <GlassPanel>
            <PanelHeader title={formatDayKey(d, { weekday: "long", day: "numeric", month: "long" })} icon={<CheckCircle2 />} subtitle={`${completed.length} completadas · ${pendingT.length} pendientes`} />
            {!dayTasks.length && !dayGoals.length ? (
              <EmptyState compact title="Sin tareas ni objetivos este día" />
            ) : (
              <ul className="space-y-1.5">
                {[...completed, ...pendingT].map((t) => {
                  const ok = isDoneOn(t, d, weekStartsOn);
                  return (
                    <li key={t.id} className="flex items-center gap-2.5 text-sm">
                      {ok ? <CheckCircle2 className="size-4 text-accent" /> : <Circle className="size-4 text-muted" />}
                      <span className={cn(!ok && "text-muted")}>{t.title}</span>
                    </li>
                  );
                })}
                {dayGoals.map((g) => (
                  <li key={g.id} className="flex items-center gap-2.5 text-sm">
                    {g.done ? <CheckCircle2 className="size-4 text-cyan" /> : <Circle className="size-4 text-muted" />}
                    <span className={cn(!g.done && "text-muted")}>Objetivo: {g.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {daySessions.length > 0 && (
              <div className="mt-4 space-y-1.5 border-t border-white/6 pt-3">
                {daySessions.map((s) => {
                  const done = (s.checklistDone[d] ?? []).filter((id) => s.checklist.some((c) => c.id === id)).length;
                  return (
                    <div key={s.id} className="flex items-center justify-between text-xs">
                      <span className="text-muted">Checklist {s.name}</span>
                      <span className="font-mono">
                        {done}/{s.checklist.length}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </GlassPanel>
          <GlassPanel>
            <PanelHeader title="Notas del día" icon={<StickyNote />} />
            {!dayNotes.length ? (
              <p className="py-2 text-xs text-muted">No escribiste notas este día.</p>
            ) : (
              <ul className="space-y-2">
                {dayNotes.map((n) => (
                  <li key={n.id} className="rounded-lg border-l-2 border-accent/40 bg-white/[0.025] px-3 py-2 text-sm whitespace-pre-wrap">
                    {n.content}
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>
        </div>

        <RecapForm key={`${d}:${existing?.updatedAt ?? "new"}`} day={d} existing={existing} />
      </div>

      <h2 className="mt-10 mb-3 font-display text-lg font-semibold">Historial</h2>
      {!history.length ? (
        <GlassPanel>
          <EmptyState compact icon={<NotebookPen />} title="Aún no hay recaps guardados" />
        </GlassPanel>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {history.map((r) => (
            <button key={r.id} onClick={() => setDay(r.date)} className={cn("glass p-4 text-left transition hover:border-white/15", r.date === d && "glow-ring")}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium capitalize">{formatDayKey(r.date, { weekday: "short", day: "numeric", month: "short" })}</p>
                <span className="text-lg">{MOODS.find((m) => m.v === r.mood)?.e ?? ""}</span>
              </div>
              <p className="mt-1.5 line-clamp-3 text-xs text-muted">{r.reflection || r.lessons || r.wins || "Sin texto"}</p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
