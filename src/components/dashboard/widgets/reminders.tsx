"use client";

import { useState } from "react";
import { Bell, Plus, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useNow } from "@/lib/store/hooks";
import { dayKey, formatTime, weekdayOfKey } from "@/lib/time";
import { WidgetFrame } from "../widget-frame";
import { Switch } from "@/components/ui/switch";
import type { Reminder } from "@/types/domain";

export function reminderAppliesOn(r: Reminder, day: string) {
  if (!r.enabled) return false;
  if (r.repeat === "daily") return true;
  if (r.repeat === "weekdays") {
    const wd = weekdayOfKey(day);
    return wd >= 1 && wd <= 5;
  }
  return r.date === day;
}

export function RemindersWidget() {
  const reminders = useCollection("reminders");
  const tz = useAppStore((s) => s.settings.timezone);
  const notifOn = useAppStore((s) => s.settings.notifications);
  const { create, update, remove } = useAppStore.getState();
  const now = useNow(30_000);
  const today = now ? dayKey(now, tz) : null;
  const nowHM = now ? formatTime(now, tz) : "00:00";
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");

  const list = reminders
    .filter((r) => r.repeat !== "once" || (today && r.date && r.date >= today))
    .sort((a, b) => a.time.localeCompare(b.time));

  return (
    <WidgetFrame title="Recordatorios" icon={<Bell />} subtitle={notifOn ? "Notificaciones activas" : "Actívalas en Ajustes"}>
      <ul className="scrollbar-thin flex-1 space-y-1 overflow-y-auto" style={{ maxHeight: 190 }}>
        {!list.length && <li className="py-6 text-center text-xs text-muted">Sin recordatorios.</li>}
        {list.map((r) => {
          const todayHit = today ? reminderAppliesOn(r, today) : false;
          const past = todayHit && r.time <= nowHM;
          return (
            <li key={r.id} className="group flex items-center gap-3 rounded-xl px-2 py-1.5">
              <span className={`w-12 font-mono text-sm tabular-nums ${past ? "text-muted line-through" : "text-accent"}`}>{r.time}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px]">{r.title}</p>
                <p className="text-[10px] text-muted">{r.repeat === "daily" ? "Diario" : r.repeat === "weekdays" ? "L–V" : r.date}</p>
              </div>
              <Switch checked={r.enabled} onCheckedChange={(v) => update("reminders", r.id, { enabled: v })} aria-label={`Activar ${r.title}`} />
              <button onClick={() => remove("reminders", r.id)} aria-label="Eliminar" className="text-muted opacity-60 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100">
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || !time || !today) return;
          create("reminders", { title: title.trim(), time, repeat: "weekdays", date: null, enabled: true, lastFiredOn: null });
          setTitle("");
          setTime("");
        }}
      >
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Recordatorio (L–V)…" aria-label="Título del recordatorio" className="glass-inset h-9 min-w-0 flex-1 rounded-xl px-3 text-[13px] outline-none placeholder:text-muted/70 focus:border-accent/50" />
        <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Hora" className="glass-inset h-9 w-[5.7rem] rounded-xl px-2 font-mono text-xs outline-none" />
        <button type="submit" disabled={!title.trim() || !time} aria-label="Añadir recordatorio" className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent hover:bg-accent/25 disabled:opacity-40">
          <Plus className="size-4" />
        </button>
      </form>
    </WidgetFrame>
  );
}
