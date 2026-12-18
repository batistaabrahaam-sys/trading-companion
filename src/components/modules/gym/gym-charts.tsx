"use client";

import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { GymStats, MuscleStat } from "@/lib/gym/progress";

/* Single-hue charts (emerald), one axis each, tooltip on every mark, table views beside them. */
const AXIS = { fill: "rgb(var(--muted))", fontSize: 11 };
const GRID = "rgb(var(--line) / 0.06)";
const TIP = {
  contentStyle: { background: "rgb(var(--bg-2) / 0.96)", border: "1px solid rgb(var(--line) / 0.1)", borderRadius: 12, fontSize: 12, color: "rgb(var(--fg))" },
  labelStyle: { color: "rgb(var(--muted))" },
  itemStyle: { color: "rgb(236 241 240)" },
};
const C = "rgb(var(--emerald))";
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function WeeklyActivityChart({ weekly, height = 200 }: { weekly: GymStats["weekly"]; height?: number }) {
  const data = weekly.map((w) => ({ label: dm(w.week), workouts: w.workouts }));
  return (
    <div style={{ height }} role="img" aria-label="Entrenamientos por semana, últimas 12 semanas">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -26, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} interval="preserveStartEnd" minTickGap={8} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS} />
          <Tooltip cursor={{ fill: "rgb(var(--line) / 0.04)" }} {...TIP} labelFormatter={(l) => `Semana del ${l}`} formatter={(v) => [v, "Entrenamientos"]} />
          <Bar dataKey="workouts" fill={C} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MuscleFrequencyChart({ muscles }: { muscles: MuscleStat[] }) {
  const data = [...muscles].sort((a, b) => b.setsRecent - a.setsRecent).map((m) => ({ label: m.label, sets: m.setsRecent }));
  return (
    <div className="h-60" role="img" aria-label="Series por grupo muscular en los últimos 14 días">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 6, bottom: 0 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} tick={AXIS} />
          <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} tick={AXIS} width={70} />
          <Tooltip cursor={{ fill: "rgb(var(--line) / 0.04)" }} {...TIP} formatter={(v) => [v, "Series (14 días)"]} />
          <Bar dataKey="sets" fill={C} radius={[0, 4, 4, 0]} maxBarSize={16} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MetricLine({ data, dataKey, name, unit, height = 180 }: { data: { date: string; [k: string]: number | string }[]; dataKey: string; name: string; unit: string; height?: number }) {
  const rows = data.map((d) => ({ ...d, label: dm(d.date) }));
  return (
    <div style={{ height }} role="img" aria-label={`${name} por sesión`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={AXIS} minTickGap={12} />
          <YAxis tickLine={false} axisLine={false} tick={AXIS} allowDecimals domain={["auto", "auto"]} />
          <Tooltip cursor={{ stroke: "rgb(var(--line) / 0.25)" }} {...TIP} formatter={(v) => [`${v} ${unit}`, name]} />
          <Line type="monotone" dataKey={dataKey} stroke={C} strokeWidth={2} dot={{ r: 4, fill: C, stroke: "rgb(8 12 16)", strokeWidth: 2 }} activeDot={{ r: 5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Sparkbars({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values);
  return (
    <div className="flex h-8 items-end gap-0.5" role="img" aria-label={label}>
      {values.map((v, i) => (
        <span key={i} className="flex-1 rounded-t-[2px] bg-[rgb(var(--emerald))]" style={{ height: `${Math.max(v ? 12 : 4, (v / max) * 100)}%`, opacity: v ? 1 : 0.18 }} />
      ))}
    </div>
  );
}
