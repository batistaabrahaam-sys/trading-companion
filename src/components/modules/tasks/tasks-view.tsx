"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, ChevronLeft, ChevronRight, CornerUpRight, History, ListChecks, Minus, Pause, Pencil, Plus, Repeat, Search, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { allow } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useToday, tasksForDay, sortTasks, isDoneOn, isRecurring, occursOn, isSuspended, taskState, TASK_STATE_LABEL, countOn, targetOf, isCounter, isWeekly, weekApplies, preferredDay, taskMonth } from "@/lib/store/hooks";
import { dayKey, formatDayKey, weekKeys, WEEKDAYS_SHORT } from "@/lib/time";
import { addMonths, monthLabel, monthOf } from "@/lib/progress/pins";
import { matches } from "@/lib/text";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Badge, PriorityPill } from "@/components/ui/badge";
import { CheckButton } from "@/components/ui/checkbox";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { Input, Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { TaskForm, draftOf, emptyTask, type TaskDraft } from "./task-form";
import { cn } from "@/lib/utils";
import type { Priority, Task, TaskState } from "@/types/domain";

type Tab = "today" | "week" | "all" | "history";

const recurrenceLabel = (t: Task) => {
  const r = t.recurrence;
  if (r.type === "none") return null;
  if (isWeekly(t)) {
    const d = preferredDay(t);
    return d == null ? "1 vez por semana" : `1 vez por semana · ${WEEKDAYS_SHORT[d]}`;
  }
  if (r.type === "weekly") return [1, 2, 3, 4, 5, 6, 0].filter((d) => r.days.includes(d)).map((d) => WEEKDAYS_SHORT[d]).join(" ");
  return r.type === "daily" ? "Diaria" : "L–V";
};

export function TasksView() {
  const hydrated = useHydrated();
  const tasks = useCollection("tasks");
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const { create, update, remove, restore, toggleTask, setTaskState, stepTask } = useAppStore.getState();
  const today = useToday();
  const [tab, setTab] = useState<Tab>("today");
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [prio, setPrio] = useState<Priority | "all">("all");
  const [state, setState] = useState<TaskState | "all">("all");
  const [editing, setEditing] = useState<Task | null>(null);
  const [creating, setCreating] = useState(false);
  // month of «Todas» and «Historial»; null = the current one
  const [picked, setPicked] = useState<string | null>(null);

  const categories = useMemo(() => Array.from(new Set(tasks.map((t) => t.category))).sort(), [tasks]);
  const filter = (list: Task[], day = today ?? "") =>
    list.filter(
      (t) =>
        matches(`${t.title} ${t.category} ${t.notes ?? ""}`, q) &&
        (cat === "all" || t.category === cat) &&
        (prio === "all" || t.priority === prio) &&
        (state === "all" || taskState(t, day, weekStartsOn) === state),
    );

  const week = today ? weekKeys(today, weekStartsOn) : [];

  const history = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (isRecurring(t)) for (const d of t.completions) map.set(d, [...(map.get(d) ?? []), t]);
      else if (t.completedAt) {
        const d = dayKey(new Date(t.completedAt), tz);
        map.set(d, [...(map.get(d) ?? []), t]);
      }
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [tasks, tz]);

  if (!hydrated || !today) return <PageSkeleton />;

  const now = monthOf(today);
  const month = picked ?? now;
  const open = (t: Task) => !isRecurring(t) && !isSuspended(t) && !t.completedAt;
  // every month keeps its own tasks; the ones that repeat are of the month that is running
  const ofMonth = tasks.filter((t) => (isRecurring(t) ? month === now : taskMonth(t, tz) === month));
  const left = tasks.filter((t) => open(t) && taskMonth(t, tz) < now);
  const leftHere = month < now ? left.filter((t) => taskMonth(t, tz) === month) : [];
  const monthHistory = history.filter(([d]) => monthOf(d) === month);
  const bring = () => {
    for (const t of leftHere) update("tasks", t.id, { dueDate: today });
    toast.success(`${leftHere.length === 1 ? "1 tarea pasada" : `${leftHere.length} tareas pasadas`} a ${monthLabel(now, { year: false })}`, {
      action: { label: "Deshacer", onClick: () => leftHere.forEach((t) => update("tasks", t.id, { dueDate: t.dueDate })) },
    });
    setPicked(null);
  };

  const monthNav = (
    <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="tasks-month">
      <Button size="icon-sm" variant="ghost" aria-label="Mes anterior" onClick={() => setPicked(addMonths(month, -1))}>
        <ChevronLeft />
      </Button>
      <h2 className="min-w-32 text-center font-display font-semibold first-letter:uppercase">{monthLabel(month)}</h2>
      <Button size="icon-sm" variant="ghost" aria-label="Mes siguiente" disabled={month >= addMonths(now, 12)} onClick={() => setPicked(addMonths(month, 1))}>
        <ChevronRight />
      </Button>
      {tab === "all" && leftHere.length > 0 && (
        <Button size="sm" className="ml-auto" onClick={bring}>
          <CornerUpRight /> Pasar {leftHere.length === 1 ? "la pendiente" : `las ${leftHere.length} pendientes`} a {monthLabel(now, { year: false })}
        </Button>
      )}
    </div>
  );

  const save = (d: TaskDraft) => {
    if (editing) {
      update("tasks", editing.id, d);
      toast.success("Tarea actualizada");
    } else {
      create("tasks", { ...d, completedAt: null, completions: [], status: "active", progress: {} });
      toast.success("Tarea creada");
    }
    setEditing(null);
    setCreating(false);
  };

  const del = (t: Task) => {
    remove("tasks", t.id);
    toast("Tarea eliminada", { action: { label: "Deshacer", onClick: () => restore("tasks", t.id) } });
  };

  const row = (t: Task, day: string) => {
    const done = isDoneOn(t, day, weekStartsOn);
    const suspended = isSuspended(t);
    const st = taskState(t, day, weekStartsOn);
    const overdue = !isRecurring(t) && !done && !suspended && t.dueDate && t.dueDate < today;
    return (
      <motion.li
        key={t.id}
        layout
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, x: 16 }}
        data-testid="task-row"
        className={cn("group flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2.5 sm:flex-nowrap", done || suspended ? "border-transparent" : "border-white/7 bg-white/[0.03]", suspended && "opacity-60")}
      >
        {suspended ? (
          <span className="grid size-5 shrink-0 place-items-center rounded-full border border-white/15 text-muted" aria-hidden>
            <Pause className="size-3" />
          </span>
        ) : (
          <CheckButton checked={done} onChange={() => toggleTask(t.id, day)} label={t.title} />
        )}
        <div className="min-w-0 flex-1 basis-[calc(100%-2rem)] sm:basis-0">
          <p className={cn("truncate text-sm", done && "text-muted line-through")}>{t.title}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
            <span>{t.category}</span>
            {recurrenceLabel(t) && (
              <span className="inline-flex items-center gap-1">
                <Repeat className="size-3" /> {recurrenceLabel(t)}
              </span>
            )}
            {t.scope === "weekly" && !isRecurring(t) && <span>Semanal</span>}
            {t.dueDate && !isRecurring(t) && (
              <span className={cn("inline-flex items-center gap-1", overdue && "text-danger")}>
                <CalendarClock className="size-3" /> {formatDayKey(t.dueDate)}
              </span>
            )}
          </div>
          {t.notes && (
            <p className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-muted/90">
              <StickyNote className="mt-px size-3 shrink-0" aria-hidden />
              <span className="line-clamp-2 break-words whitespace-pre-line">{t.notes}</span>
            </p>
          )}
        </div>
        {/* on phones the controls go to a second line, under the title */}
        <div className="ml-8 flex w-full flex-wrap items-center gap-2 sm:ml-0 sm:w-auto sm:flex-nowrap">
          {isCounter(t) && !suspended && <Counter task={t} day={day} onStep={(delta) => stepTask(t.id, day, delta)} />}
          <StateSelect value={st} onChange={(v) => setTaskState(t.id, day, v)} title={t.title} />
          <PriorityPill priority={t.priority} />
          <div className="ml-auto flex sm:ml-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            <Button size="icon-sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(t)}>
              <Pencil />
            </Button>
            <Button size="icon-sm" variant="ghost" aria-label="Eliminar" onClick={() => del(t)}>
              <Trash2 />
            </Button>
          </div>
        </div>
      </motion.li>
    );
  };

  const list_ = (list: Task[], day: string) =>
    list.length ? (
      <ul className="space-y-1.5">
        <AnimatePresence initial={false}>
          {list.map((t) => row(t, day))}
        </AnimatePresence>
      </ul>
    ) : (
      <EmptyState compact icon={<ListChecks />} title={q || cat !== "all" || prio !== "all" || state !== "all" ? "Sin resultados con estos filtros" : "No hay tareas aquí"} />
    );

  const todayList = sortTasks(filter(tasksForDay(tasks, today, tz, weekStartsOn)), today, weekStartsOn);
  // Paused tasks that would be due today stay visible (dimmed, last) so they can be resumed.
  const pausedToday = filter(tasks.filter((t) => isSuspended(t) && tasksForDay([{ ...t, status: "active" }], today, tz, weekStartsOn).length > 0));
  // done once per week: weekly habits and one-off tasks of the week
  const weekly = filter(tasks.filter((t) => !isSuspended(t) && (isRecurring(t) ? isWeekly(t) && weekApplies(t, today, weekStartsOn, tz) : t.scope === "weekly" && taskMonth(t, tz) === now)));

  return (
    <div>
      <PageHeader
        eyebrow="Task Manager"
        title="Tareas y rutinas"
        description="Diarias, semanales y recurrentes. Las recurrentes alimentan tus hábitos."
        actions={
          <Button variant="primary" onClick={() => allow("tasks") && setCreating(true)}>
            <Plus /> Nueva tarea
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmented<Tab>
          value={tab}
          onChange={(t) => {
            setTab(t);
            setPicked(null);
          }}
          options={[
            { value: "today", label: "Hoy" },
            { value: "week", label: "Semana" },
            { value: "all", label: "Todas" },
            { value: "history", label: "Historial" },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-0 basis-full sm:w-56 sm:basis-auto sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="pl-9" aria-label="Buscar tareas" />
          </div>
          <Select value={cat} onChange={(e) => setCat(e.target.value)} className="w-auto" aria-label="Categoría">
            <option value="all">Todas las categorías</option>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Select value={prio} onChange={(e) => setPrio(e.target.value as Priority | "all")} className="w-auto" aria-label="Prioridad">
            <option value="all">Toda prioridad</option>
            <option value="high">Alta</option>
            <option value="medium">Media</option>
            <option value="low">Baja</option>
          </Select>
          <Select value={state} onChange={(e) => setState(e.target.value as TaskState | "all")} className="w-auto" aria-label="Estado">
            <option value="all">Todo estado</option>
            {(Object.keys(TASK_STATE_LABEL) as TaskState[]).map((k) => (
              <option key={k} value={k}>
                {TASK_STATE_LABEL[k]}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {left.length > 0 && month === now && (
        <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted" data-testid="left-behind">
          {left.length === 1 ? "1 tarea quedó" : `${left.length} tareas quedaron`} sin terminar en meses anteriores.
          <button
            type="button"
            className="font-medium text-accent hover:underline"
            onClick={() => {
              setPicked(left.map((t) => taskMonth(t, tz)).sort().at(-1)!);
              setTab("all");
            }}
          >
            Ver
          </button>
        </p>
      )}

      {tab === "today" && (
        <GlassPanel>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display font-semibold">{formatDayKey(today, { weekday: "long", day: "numeric", month: "long" })}</h2>
            <Badge tone="accent">
              {todayList.filter((t) => isDoneOn(t, today, weekStartsOn)).length}/{todayList.length}
            </Badge>
          </div>
          {list_([...todayList, ...pausedToday], today)}
        </GlassPanel>
      )}

      {tab === "week" && (
        <div className="space-y-4">
          {weekly.length > 0 && (
            <GlassPanel>
              <h2 className="mb-3 font-display font-semibold">Una vez esta semana</h2>
              {list_(sortTasks(weekly, today, weekStartsOn), today)}
            </GlassPanel>
          )}
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {week.map((d) => {
              const list = sortTasks(
                filter(
                  tasks.filter((t) => !isSuspended(t) && !isWeekly(t) && (isRecurring(t) ? occursOn(t, d, weekStartsOn, tz) : t.scope === "daily" && t.dueDate === d)),
                  d,
                ),
                d,
                weekStartsOn,
              );
              return (
                <GlassPanel key={d} className={cn(d === today && "glow-ring")}>
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className={cn("font-display text-sm font-semibold capitalize", d === today && "text-accent")}>{formatDayKey(d, { weekday: "long", day: "numeric" })}</h3>
                    <span className="font-mono text-xs text-muted">
                      {list.filter((t) => isDoneOn(t, d, weekStartsOn)).length}/{list.length}
                    </span>
                  </div>
                  {list.length ? (
                    <ul className="space-y-1">
                      {list.map((t) => {
                        const done = isDoneOn(t, d, weekStartsOn);
                        return (
                          <li key={t.id} className="flex items-center gap-2.5 py-1">
                            <CheckButton checked={done} onChange={() => toggleTask(t.id, d)} label={t.title} />
                            <span className={cn("min-w-0 flex-1 truncate text-[13px]", done && "text-muted line-through")}>{t.title}</span>
                            {isCounter(t) && (
                              <span className="font-mono text-[11px] text-muted tabular-nums">
                                {countOn(t, d, weekStartsOn)}/{targetOf(t)}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="py-3 text-center text-xs text-muted">Libre</p>
                  )}
                </GlassPanel>
              );
            })}
          </div>
        </div>
      )}

      {tab === "all" && (
        <GlassPanel>
          {monthNav}
          {list_(sortTasks(filter(ofMonth), today, weekStartsOn), today)}
        </GlassPanel>
      )}

      {tab === "history" && (
        <GlassPanel>
          {monthNav}
          {!monthHistory.length ? (
            <EmptyState compact icon={<History />} title={`Sin tareas completadas en ${monthLabel(month, { year: false })}`} />
          ) : (
            <ol className="space-y-5">
              {monthHistory.map(([d, list]) => {
                const f = filter(list);
                if (!f.length) return null;
                return (
                  <li key={d}>
                    <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{formatDayKey(d, { weekday: "long", day: "numeric", month: "long" })}</p>
                    <ul className="space-y-1 border-l border-white/10 pl-4">
                      {f.map((t) => (
                        <li key={t.id} className="flex items-center gap-2 text-sm">
                          <span className="size-1.5 rounded-full bg-accent" />
                          <span className="flex-1 truncate">{t.title}</span>
                          <span className="text-[11px] text-muted">{t.category}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ol>
          )}
        </GlassPanel>
      )}

      <Dialog open={creating || !!editing} onOpenChange={(o) => !o && (setCreating(false), setEditing(null))}>
        {(creating || editing) && (
          <DialogContent title={editing ? "Editar tarea" : "Nueva tarea"}>
            <TaskForm key={editing?.id ?? "new"} initial={editing ? draftOf(editing) : emptyTask(today)} categories={categories} submitLabel={editing ? "Guardar" : "Crear tarea"} onSubmit={save} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

const STATE_TONE: Record<TaskState, string> = {
  progress: "border-[rgb(var(--blue)/0.35)] bg-[rgb(var(--blue)/0.1)] text-[rgb(var(--blue))]",
  done: "border-[rgb(var(--emerald)/0.35)] bg-[rgb(var(--emerald)/0.1)] text-[rgb(var(--emerald))]",
  suspended: "border-white/15 bg-white/5 text-muted",
};

/** Compact status picker: En progreso / Hecho / Suspendido. */
function StateSelect({ value, onChange, title }: { value: TaskState; onChange: (v: TaskState) => void; title: string }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as TaskState)}
      aria-label={`Estado de ${title}`}
      className={cn("h-7 shrink-0 cursor-pointer appearance-none rounded-full border px-2.5 text-[11px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-accent/50", STATE_TONE[value])}
    >
      {(Object.keys(TASK_STATE_LABEL) as TaskState[]).map((k) => (
        <option key={k} value={k} className="bg-[rgb(var(--bg-2))] text-fg">
          {TASK_STATE_LABEL[k]}
        </option>
      ))}
    </select>
  );
}

/** − count/target + for tasks that are done several times. */
function Counter({ task, day, onStep }: { task: Task; day: string; onStep: (delta: number) => void }) {
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const n = countOn(task, day, weekStartsOn);
  const target = targetOf(task);
  return (
    <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] p-0.5" role="group" aria-label={`Contador de ${task.title}`}>
      <button
        type="button"
        onClick={() => onStep(-1)}
        disabled={n <= 0}
        aria-label="Restar una vez"
        className="grid size-6 place-items-center rounded-full text-muted hover:bg-white/10 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent"
      >
        <Minus className="size-3" />
      </button>
      <span className={cn("min-w-[2.75rem] text-center font-mono text-[11px] tabular-nums", n >= target ? "text-[rgb(var(--emerald))]" : "text-fg/85")} aria-live="polite">
        {n}/{target}
      </span>
      <button
        type="button"
        onClick={() => onStep(1)}
        disabled={n >= target}
        aria-label="Sumar una vez"
        className="grid size-6 place-items-center rounded-full text-muted hover:bg-white/10 hover:text-fg disabled:opacity-30 disabled:hover:bg-transparent"
      >
        <Plus className="size-3" />
      </button>
    </div>
  );
}
