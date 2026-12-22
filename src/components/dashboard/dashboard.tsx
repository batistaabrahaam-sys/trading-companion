"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { motion } from "framer-motion";
import { Check, LayoutDashboard, RotateCcw, Eye } from "lucide-react";
import { useAppStore, defaultWidgetLayout } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import type { WidgetId } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/panel";
import { WidgetEditContext } from "./edit-context";
import { CarPanel } from "@/components/car/car-panel";
import { CAR_NAME } from "@/lib/car/look";
import { cn } from "@/lib/utils";
import { DashboardHero, DashboardTopbar, MonthPanel, RulePanel } from "./hero";
import { ActivityWidget } from "./widgets/activity";
import { NextSessionWidget } from "./widgets/next-session";
import { SessionClocksWidget } from "./widgets/session-clocks";
import { TasksWidget } from "./widgets/tasks";
import { GoalsWidget } from "./widgets/goals";
import { NotesWidget } from "./widgets/notes";
import { RemindersWidget } from "./widgets/reminders";
import { RuleWidget } from "./widgets/rule";
import { CompanionWidget } from "./widgets/companion";
import { HabitsWidget } from "./widgets/habits";

export const WIDGET_META: Record<WidgetId, { label: string; render: () => React.ReactNode }> = {
  "next-session": { label: "Próxima sesión", render: () => <NextSessionWidget /> },
  "session-clocks": { label: "Relojes de sesiones", render: () => <SessionClocksWidget /> },
  tasks: { label: "Prioridades de hoy", render: () => <TasksWidget /> },
  goals: { label: "Objetivos diarios", render: () => <GoalsWidget /> },
  notes: { label: "Notas rápidas", render: () => <NotesWidget /> },
  reminders: { label: "Recordatorios", render: () => <RemindersWidget /> },
  rule: { label: "Regla del día", render: () => <RuleWidget /> },
  companion: { label: "AI Companion", render: () => <CompanionWidget /> },
  habits: { label: "Hábitos de la semana", render: () => <HabitsWidget /> },
  activity: { label: "Actividad reciente", render: () => <ActivityWidget /> },
};

function SortableWidget({ id, editing, onHide, index }: { id: WidgetId; editing: boolean; onHide: () => void; index: number }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !editing });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }}
      className={isDragging ? "opacity-80" : undefined}
    >
      <motion.div
        className="h-full"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.04 * index, duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
      >
        <WidgetEditContext.Provider value={{ editing, hide: onHide, handleProps: { ...attributes, ...listeners } }}>
          {WIDGET_META[id].render()}
        </WidgetEditContext.Provider>
      </motion.div>
    </div>
  );
}

export function Dashboard() {
  const hydrated = useHydrated();
  const widgets = useAppStore((s) => s.settings.widgets);
  const car = useAppStore((s) => s.settings.car);
  const setSettings = useAppStore((s) => s.setSettings);
  const [editing, setEditing] = useState(false);

  const visible = useMemo(() => widgets.filter((w) => w.visible).map((w) => w.id), [widgets]);
  const hidden = widgets.filter((w) => !w.visible);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const ids = widgets.map((w) => w.id);
    const from = ids.indexOf(active.id as WidgetId);
    const to = ids.indexOf(over.id as WidgetId);
    setSettings({ widgets: arrayMove(widgets, from, to) });
  };

  const setVisible = (id: WidgetId, v: boolean) => setSettings({ widgets: widgets.map((w) => (w.id === id ? { ...w, visible: v } : w)) });

  if (!hydrated) return <PageSkeleton />;

  return (
    <div>
      <DashboardTopbar />
      {/* with the car there are four blocks: one row only on wide screens, the greeting on its own row before that */}
      <div
        className={cn(
          "mb-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0",
          car.visible && "2xl:grid-cols-[minmax(0,0.62fr)_minmax(0,1.08fr)_minmax(0,0.92fr)_minmax(0,0.72fr)]",
        )}
        data-tour="dashboard"
      >
        <div className={car.visible ? "md:col-span-2 xl:col-span-3 2xl:col-span-1" : "md:col-span-2 xl:col-span-1"}>
          <DashboardHero />
        </div>
        <div>
          <MonthPanel />
        </div>
        {car.visible && (
          <div>
            <CarPanel editing={editing} />
          </div>
        )}
        <div className={car.visible ? "md:col-span-2 xl:col-span-1" : undefined}>
          <RulePanel />
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-display text-[15px] font-semibold">Tu día</h2>
          <p className="text-xs text-muted">{editing ? "Arrastra desde el asa para reordenar. Oculta lo que no uses." : "Próxima sesión, tareas y actividad. Personalízalo con «Organizar»."}</p>
        </div>
        <div className="flex gap-2">
          {editing && (
            <Button size="sm" variant="ghost" onClick={() => setSettings({ widgets: defaultWidgetLayout() })}>
              <RotateCcw /> Restablecer
            </Button>
          )}
          <Button size="sm" variant={editing ? "primary" : "glass"} onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
            {editing ? <Check /> : <LayoutDashboard />} {editing ? "Listo" : "Organizar"}
          </Button>
        </div>
      </div>

      {editing && (hidden.length > 0 || !car.visible) && (
        <div className="glass mb-4 flex flex-wrap items-center gap-2 p-3">
          <span className="mr-1 text-xs text-muted">Añadir al inicio:</span>
          {!car.visible && (
            <button onClick={() => setSettings({ car: { ...car, visible: true } })} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/10 px-3 text-xs hover:border-accent/50 hover:text-accent">
              <Eye className="size-3.5" /> {CAR_NAME}
            </button>
          )}
          {hidden.map((w) => (
            <button key={w.id} onClick={() => setVisible(w.id, true)} className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/10 px-3 text-xs hover:border-accent/50 hover:text-accent">
              <Eye className="size-3.5" /> {WIDGET_META[w.id].label}
            </button>
          ))}
        </div>
      )}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={visible} strategy={rectSortingStrategy}>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
            {visible.map((id, i) => (
              <SortableWidget key={id} id={id} index={i} editing={editing} onHide={() => setVisible(id, false)} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {visible.length === 0 && (
        <p className="glass p-8 text-center text-sm text-muted">Todos los widgets están ocultos. Pulsa «Organizar» para mostrarlos.</p>
      )}
    </div>
  );
}
