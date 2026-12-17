"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LineChart as LineIcon, Table2 } from "lucide-react";
import type { SeriesPoint, VolatilitySnapshot } from "@/lib/volatility/types";
import { GlassPanel, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { fmtDay, fmtNum } from "./parts";

type Metric = "vxn" | "atr";
type Span = "3m" | "6m" | "1y" | "2y";
const SPAN_POINTS: Record<Span, number> = { "3m": 63, "6m": 126, "1y": 252, "2y": 504 };
const META: Record<Metric, { label: string; unit: string; digits: number; desc: string }> = {
  vxn: { label: "VXN", unit: "", digits: 2, desc: "Volatilidad implícita del Nasdaq-100 (cierre diario)" },
  atr: { label: "ATR(14) NQ", unit: " pts", digits: 1, desc: "Volatilidad realizada de NQ: rango verdadero medio de 14 sesiones" },
};
const AXIS = { fill: "rgb(var(--muted))", fontSize: 11 };
const tickDate = (d: string) => new Intl.DateTimeFormat("es", { month: "short", year: "2-digit", timeZone: "UTC" }).format(new Date(`${d}T12:00:00Z`));

/** Line of one volatility measure with the low / medium / high zones of its own last year. One measure at a time: they do not share a scale. */
export function VolChart({ data, className }: { data: VolatilitySnapshot; className?: string }) {
  const hasAtr = data.series.atr.length > 0;
  const [metric, setMetric] = useState<Metric>("vxn");
  const [span, setSpan] = useState<Span>("1y");
  const [table, setTable] = useState(false);
  const m = hasAtr ? metric : "vxn";
  const series: SeriesPoint[] = useMemo(() => data.series[m].slice(-SPAN_POINTS[span]), [data, m, span]);
  const bands = data.bands[m];
  const meta = META[m];

  const [lo, hi] = useMemo(() => {
    if (!series.length) return [0, 1];
    const vals = series.map((p) => p.value);
    const min = Math.min(...vals, bands?.[0] ?? Infinity);
    const max = Math.max(...vals, bands?.[1] ?? -Infinity);
    const pad = (max - min) * 0.08 || 1;
    return [Math.max(0, min - pad), max + pad];
  }, [series, bands]);

  return (
    <GlassPanel className={cn("flex flex-col", className)} aria-label="Histórico de volatilidad">
      <PanelHeader
        title="Histórico de volatilidad"
        subtitle={meta.desc}
        icon={<LineIcon />}
        action={
          <button
            type="button"
            onClick={() => setTable((v) => !v)}
            aria-pressed={table}
            className={cn("grid size-8 place-items-center rounded-lg transition hover:bg-white/5", table ? "text-accent" : "text-muted hover:text-fg")}
            aria-label={table ? "Ver gráfico" : "Ver tabla de datos"}
            title={table ? "Ver gráfico" : "Ver tabla de datos"}
          >
            <Table2 className="size-4" />
          </button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        {hasAtr ? (
          <Segmented<Metric>
            size="sm"
            value={m}
            onChange={setMetric}
            className="[&_button]:whitespace-nowrap"
            options={[
              { value: "vxn", label: "VXN" },
              { value: "atr", label: "ATR(14) NQ" },
            ]}
          />
        ) : (
          <span className="text-xs text-muted">VXN · el ATR de NQ aparece al configurar su fuente</span>
        )}
        <Segmented<Span>
          size="sm"
          value={span}
          onChange={setSpan}
          options={[
            { value: "3m", label: "3M" },
            { value: "6m", label: "6M" },
            { value: "1y", label: "1A" },
            { value: "2y", label: "2A" },
          ]}
        />
      </div>

      {table ? (
        <div className="scrollbar-thin max-h-72 overflow-y-auto rounded-xl border border-white/6">
          <table className="w-full text-left text-xs tabular-nums">
            <caption className="sr-only">
              {meta.label}, últimas {series.length} sesiones
            </caption>
            <thead className="sticky top-0 bg-bg/90 text-muted backdrop-blur">
              <tr>
                <th className="px-3 py-2 font-medium">Fecha</th>
                <th className="px-3 py-2 text-right font-medium">{meta.label}</th>
              </tr>
            </thead>
            <tbody>
              {[...series].reverse().map((p) => (
                <tr key={p.date} className="border-t border-white/5">
                  <td className="px-3 py-1.5 text-fg/80">{fmtDay(p.date)}</td>
                  <td className="px-3 py-1.5 text-right">{fmtNum(p.value, meta.digits)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-64 sm:h-72" role="img" aria-label={`${meta.label}: ${series.length} sesiones, último valor ${fmtNum(series.at(-1)?.value, meta.digits)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id="vol-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgb(var(--accent))" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="rgb(var(--accent))" stopOpacity={0} />
                </linearGradient>
              </defs>
              {bands && (
                <>
                  <ReferenceArea y1={lo} y2={bands[0]} fill="rgb(var(--emerald))" fillOpacity={0.06} stroke="none" ifOverflow="hidden" />
                  <ReferenceArea y1={bands[0]} y2={bands[1]} fill="rgb(var(--orange))" fillOpacity={0.05} stroke="none" ifOverflow="hidden" />
                  <ReferenceArea y1={bands[1]} y2={hi} fill="rgb(var(--danger))" fillOpacity={0.06} stroke="none" ifOverflow="hidden" />
                </>
              )}
              <CartesianGrid vertical={false} stroke="rgb(255 255 255 / 0.05)" />
              <XAxis dataKey="date" tickFormatter={tickDate} tickLine={false} axisLine={false} tick={AXIS} minTickGap={36} />
              <YAxis domain={[lo, hi]} tickLine={false} axisLine={false} tick={AXIS} width={52} tickFormatter={(v: number) => fmtNum(v, m === "vxn" ? 0 : 0)} />
              <Tooltip
                cursor={{ stroke: "rgb(255 255 255 / 0.25)", strokeWidth: 1 }}
                contentStyle={{ background: "rgb(var(--bg) / 0.92)", border: "1px solid rgb(255 255 255 / 0.1)", borderRadius: 12, fontSize: 12, backdropFilter: "blur(12px)" }}
                labelStyle={{ color: "rgb(var(--muted))", marginBottom: 2 }}
                itemStyle={{ color: "rgb(var(--fg))" }}
                labelFormatter={(d) => fmtDay(String(d))}
                formatter={(v) => [`${fmtNum(Number(v), meta.digits)}${meta.unit}`, meta.label]}
              />
              <Area type="monotone" dataKey="value" stroke="rgb(var(--accent))" strokeWidth={2} fill="url(#vol-fill)" dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "rgb(var(--bg))" }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      {bands && !table && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-emerald/40" /> Baja &lt; {fmtNum(bands[0], meta.digits)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-orange/40" /> Media {fmtNum(bands[0], meta.digits)}–{fmtNum(bands[1], meta.digits)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="size-2.5 rounded-sm bg-danger/40" /> Alta &gt; {fmtNum(bands[1], meta.digits)}
          </span>
          <span>Zonas = tercios del último año (percentiles 33 y 67).</span>
        </p>
      )}
    </GlassPanel>
  );
}
