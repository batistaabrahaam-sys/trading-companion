"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Target, Plus, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday } from "@/lib/store/hooks";
import { WidgetFrame } from "../widget-frame";
import { EmptyState } from "@/components/ui/panel";
import { CheckButton } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

export function GoalsWidget() {
  const goals = useCollection("goals");
  const today = useToday();
  const { create, update, remove } = useAppStore.getState();
  const [text, setText] = useState("");
  const list = goals.filter((g) => g.date === today).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const done = list.filter((g) => g.done).length;

  return (
    <WidgetFrame title="Objetivos diarios" icon={<Target />} subtitle={list.length ? `${done} de ${list.length}` : "Proceso, no resultado"}>
      {list.length > 0 && (
        <div className="mb-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <motion.div className="h-full rounded-full bg-accent shadow-[0_0_10px_rgb(var(--accent))]" animate={{ width: `${(done / list.length) * 100}%` }} />
        </div>
      )}
      <div className="scrollbar-thin flex-1 overflow-y-auto" style={{ maxHeight: 200 }}>
        {!list.length ? (
          <EmptyState compact title="Define 1–3 objetivos de proceso" description="Ej.: «Respetar el stop en todas las operaciones»." />
        ) : (
          <ul className="space-y-1">
            <AnimatePresence initial={false}>
              {list.map((g) => (
                <motion.li key={g.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="group flex items-center gap-3 rounded-lg px-1 py-1.5">
                  <CheckButton checked={g.done} onChange={() => update("goals", g.id, { done: !g.done })} label={g.text} />
                  <span className={cn("flex-1 text-[13px]", g.done && "text-muted line-through")}>{g.text}</span>
                  <button onClick={() => remove("goals", g.id)} aria-label="Eliminar objetivo" className="text-muted opacity-60 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100">
                    <X className="size-3.5" />
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || !today) return;
          create("goals", { date: today, text: text.trim(), done: false });
          setText("");
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Nuevo objetivo…" aria-label="Nuevo objetivo" className="glass-inset h-9 min-w-0 flex-1 rounded-xl px-3 text-[13px] outline-none placeholder:text-muted/70 focus:border-accent/50" />
        <button type="submit" disabled={!text.trim()} aria-label="Añadir objetivo" className="grid size-9 place-items-center rounded-xl bg-accent/15 text-accent hover:bg-accent/25 disabled:opacity-40">
          <Plus className="size-4" />
        </button>
      </form>
    </WidgetFrame>
  );
}
