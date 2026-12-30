"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, GripHorizontal } from "lucide-react";
import { Reorder } from "framer-motion";
import type { AccentName, TradingSession } from "@/types/domain";
import { Field, Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { convertSchedule, listTimezones, WEEKDAYS_SHORT, zoneCity } from "@/lib/time";
import { uid, useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { ACCENT_DOT } from "@/components/ui/badge";

export type SessionDraft = Pick<TradingSession, "name" | "timezone" | "start" | "end" | "days" | "color" | "checklist" | "reminderMinutes">;

export const emptySession = (tz: string): SessionDraft => ({
  name: "",
  timezone: tz,
  start: "09:00",
  end: "17:00",
  days: [1, 2, 3, 4, 5],
  color: "emerald",
  checklist: [],
  reminderMinutes: 15,
});

const COLORS: AccentName[] = ["blue", "emerald", "cyan", "violet", "orange", "gold"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function SessionForm({ initial, onSubmit, submitLabel }: { initial: SessionDraft; onSubmit: (d: SessionDraft) => void; submitLabel: string }) {
  const tz = useAppStore((s) => s.settings.timezone);
  const [at] = useState(() => new Date());
  // hours and days are written in the person's own time by default, and saved in the market's
  const [mine, setMine] = useState(true);
  const [d, setD] = useState<SessionDraft>(() => convertSchedule(initial, initial.timezone, tz, at));
  const [item, setItem] = useState("");
  const zones = useMemo(() => listTimezones(), []);
  const set = <K extends keyof SessionDraft>(k: K, v: SessionDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const away = d.timezone !== tz;
  const other = mine ? convertSchedule(d, tz, d.timezone, at) : convertSchedule(d, d.timezone, tz, at);
  const valid = d.name.trim() && d.start && d.end && d.days.length;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSubmit({ ...(mine ? other : d), name: d.name.trim() });
      }}
    >
      <Field label="Nombre">
        <Input value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Nueva York — apertura" required autoFocus />
      </Field>
      <Field label="Zona horaria del mercado" hint="La sesión sigue el reloj de esta zona: el horario de verano se aplica automáticamente.">
        <Select value={d.timezone} onChange={(e) => set("timezone", e.target.value)}>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z.replace(/_/g, " ")}
            </option>
          ))}
        </Select>
      </Field>
      {away && (
        <Field group label="¿En qué hora la escribes?">
          <Segmented<"mine" | "market">
            className="w-full"
            value={mine ? "mine" : "market"}
            onChange={(v) => {
              if ((v === "mine") === mine) return;
              setD(other);
              setMine(v === "mine");
            }}
            options={[
              { value: "mine", label: "Mi hora" },
              { value: "market", label: "Hora del mercado" },
            ]}
          />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Inicio">
          <Input type="time" value={d.start} onChange={(e) => set("start", e.target.value)} required className="font-mono" />
        </Field>
        <Field label="Fin" hint={d.end <= d.start ? "Cruza medianoche" : undefined}>
          <Input type="time" value={d.end} onChange={(e) => set("end", e.target.value)} required className="font-mono" />
        </Field>
      </div>
      {away && d.start && d.end && (
        <p data-testid="other-time" className="glass-inset rounded-xl px-3 py-2 text-xs text-muted">
          {mine ? `En ${zoneCity(d.timezone)}` : "En tu hora"}: <span className="font-mono font-medium text-fg">{other.start}–{other.end}</span>
        </p>
      )}
      <Field label="Días">
        <div className="flex gap-1.5">
          {DAY_ORDER.map((wd) => {
            const on = d.days.includes(wd);
            return (
              <button
                type="button"
                key={wd}
                aria-pressed={on}
                onClick={() => set("days", on ? d.days.filter((x) => x !== wd) : [...d.days, wd])}
                className={cn("size-9 rounded-xl border text-xs font-semibold transition", on ? "border-accent/50 bg-accent/15 text-accent" : "border-white/10 text-muted hover:text-fg")}
              >
                {WEEKDAYS_SHORT[wd]}
              </button>
            );
          })}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Color">
          <div className="flex min-h-10 flex-wrap items-center gap-2">
            {COLORS.map((c) => (
              <button
                type="button"
                key={c}
                aria-label={c}
                aria-pressed={d.color === c}
                onClick={() => set("color", c)}
                className={cn("size-7 rounded-full ring-offset-2 ring-offset-bg-2 transition", ACCENT_DOT[c], d.color === c ? "ring-2 ring-white/70" : "opacity-60 hover:opacity-100")}
              />
            ))}
          </div>
        </Field>
        <Field label="Aviso previo">
          <Select value={d.reminderMinutes ?? "off"} onChange={(e) => set("reminderMinutes", e.target.value === "off" ? null : Number(e.target.value))}>
            <option value="off">Sin aviso</option>
            {[5, 10, 15, 30, 60].map((m) => (
              <option key={m} value={m}>
                {m} min antes
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field label={`Checklist de la sesión (${d.checklist.length})`}>
        <Reorder.Group axis="y" values={d.checklist} onReorder={(v) => set("checklist", v)} className="space-y-1.5">
          {d.checklist.map((c) => (
            <Reorder.Item key={c.id} value={c} className="glass-inset flex items-center gap-2 rounded-xl px-2 py-1.5">
              <GripHorizontal className="size-4 shrink-0 cursor-grab text-muted" />
              <input
                value={c.text}
                onChange={(e) => set("checklist", d.checklist.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)))}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                aria-label="Elemento del checklist"
              />
              <button type="button" onClick={() => set("checklist", d.checklist.filter((x) => x.id !== c.id))} aria-label="Quitar" className="text-muted hover:text-danger">
                <Trash2 className="size-3.5" />
              </button>
            </Reorder.Item>
          ))}
        </Reorder.Group>
        <div className="mt-1.5 flex gap-2">
          <Input
            value={item}
            onChange={(e) => setItem(e.target.value)}
            placeholder="Revisar calendario económico"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (item.trim()) {
                  set("checklist", [...d.checklist, { id: uid(), text: item.trim() }]);
                  setItem("");
                }
              }
            }}
          />
          <Button
            size="icon"
            variant="outline"
            aria-label="Añadir elemento"
            onClick={() => {
              if (item.trim()) {
                set("checklist", [...d.checklist, { id: uid(), text: item.trim() }]);
                setItem("");
              }
            }}
          >
            <Plus />
          </Button>
        </div>
      </Field>
      <div className="flex justify-end pt-2">
        <Button type="submit" variant="primary" disabled={!valid}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
