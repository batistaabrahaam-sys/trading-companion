"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ListChecks, Plus, Repeat } from "lucide-react";
import { allow } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday, tasksForDay, sortTasks, isDoneOn, isRecurring, isCounter, countOn, targetOf } from "@/lib/store/hooks";
import { WidgetFrame } from "../widget-frame";
import { EmptyState } from "@/components/ui/panel";
import { CheckButton } from "@/components/ui/checkbox";
import { PriorityPill } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Priority } from "@/types/domain";

export function TasksWidget() {
  const tasks = useCollection("tasks");
  const tz = useAppStore((s) => s.settings.timezone);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const toggle = useAppStore((s) => s.toggleTask);
  const create = useAppStore((s) => s.create);
  const today = useToday();
  const [title, setTitle] = useState("");
  const [prio, setPrio] = useState<Priority>("medium");

  const list = today ? sortTasks(tasksForDay(tasks, today, tz, weekStartsOn), today, weekStartsOn) : [];
  const done = today ? list.filter((t) => isDoneOn(t, today, weekStartsOn)).length : 0;

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !allow("tasks")) return;
    create("tasks", { title: title.trim(), priority: prio, category: "General", scope: "daily", dueDate: today, recurrence: { type: "none" }, completedAt: null, completions: [] });
    setTitle("");
  };

  return (
    <WidgetFrame title="Prioridades de hoy" icon={<ListChecks />} href="/app/tasks" subtitle={list.length ? `${done}/${list.length} completadas` : undefined}>
      <div className="scrollbar-thin -mx-1 flex-1 overflow-y-auto px-1 pb-2 [mask-image:linear-gradient(to_bottom,black_85%,transparent)]" style={{ maxHeight: 236 }}>
        {!list.length ? (
          <EmptyState compact title="Nada pendiente hoy" description="Añade tu primera tarea abajo." />
        ) : (
          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {list.map((t) => {
                const d = today ? isDoneOn(t, today, weekStartsOn) : false;
                return (
                  <motion.li
                    layout
                    key={t.id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 12 }}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors",
                      d ? "border-transparent bg-transparent" : "border-white/7 bg-white/[0.035]",
                    )}
                  >
                    <CheckButton checked={d} onChange={() => today && toggle(t.id, today)} label={`Completar ${t.title}`} />
                    <span className={cn("min-w-0 flex-1 truncate text-[13px]", d && "text-muted line-through")}>{t.title}</span>
                    {today && isCounter(t) && (
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {countOn(t, today, weekStartsOn)}/{targetOf(t)}
                      </span>
                    )}
                    {isRecurring(t) && <Repeat className="size-3.5 shrink-0 text-muted" aria-label="Recurrente" />}
                    <PriorityPill priority={t.priority} />
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Nueva tarea para hoy…"
          aria-label="Nueva tarea"
          className="glass-inset h-9 min-w-0 flex-1 rounded-xl px-3 text-[13px] outline-none placeholder:text-muted/70 focus:border-accent/50"
        />
        <select
          value={prio}
          onChange={(e) => setPrio(e.target.value as Priority)}
          aria-label="Prioridad"
          className="glass-inset h-9 rounded-xl px-2 text-xs text-muted outline-none [&>option]:bg-bg-2"
        >
          <option value="high">Alta</option>
          <option value="medium">Media</option>
          <option value="low">Baja</option>
        </select>
        <button type="submit" aria-label="Añadir tarea" disabled={!title.trim()} className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent transition hover:bg-accent/25 disabled:opacity-40">
          <Plus className="size-4" />
        </button>
      </form>
    </WidgetFrame>
  );
}
