"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight, KeyRound, LayoutGrid, Table2 } from "lucide-react";
import type { DayRecord, SourceInfo, VolatilitySnapshot } from "@/lib/volatility/types";
import { squarify, squarifyGroups, type GroupTile } from "@/lib/volatility/treemap";
import { GlassPanel, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { fmtClock, fmtDay, fmtNum, fmtSigned, ordinal } from "./parts";
import {
  ClassLegend,
  DAY_CLASS,
  fmtLongDay,
  fmtShortDay,
  fmtWeekday,
  groupDays,
  meanRange,
  SHORT_SESSION_HOURS,
  type Grouping,
  type Period,
} from "./history-meta";
import { DayDetail } from "./day-detail";

const HEADER = 20;
const PAD = 2;
const TIP_W = 236;
const TIP_H = 214;

type Tip = { date: string; x: number; y: number; mode: "hover" | "pin" | "focus" };

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setSize((s) => (Math.abs(s.w - width) < 0.5 && Math.abs(s.h - height) < 0.5 ? s : { w: width, h: height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function layout(days: DayRecord[], by: Grouping, w: number, h: number): GroupTile<DayRecord>[] {
  if (!w || !h || !days.length) return [];
  const bySize = (list: DayRecord[]) => list.map((d) => ({ value: d.range, item: d })).sort((a, b) => b.value - a.value);
  if (by === "none") {
    return [{ key: "all", label: "", x: 0, y: 0, w, h, header: false, tiles: squarify(bySize(days), { x: 0, y: 0, w, h }) }];
  }
  const groups = groupDays(days, by).map((g) => ({
    key: g.key,
    label: `${g.label} · media ${fmtNum(meanRange(g.days), 0)} pts · ${g.days.length} ses.`,
    items: bySize(g.days),
  }));
  return squarifyGroups(groups, { x: 0, y: 0, w, h }, { header: HEADER, pad: PAD });
}

function TipCard({ day, mode, onOpen }: { day: DayRecord; mode: Tip["mode"]; onOpen: () => void }) {
  const m = DAY_CLASS[day.cls];
  const rows: [string, React.ReactNode][] = [
    ["High", fmtNum(day.high)],
    ["Low", fmtNum(day.low)],
    ["Daily Range", `${fmtNum(day.range, 2)} pts`],
    ["ATR del día", day.atr != null ? `${fmtNum(day.atr, 1)} pts` : "—"],
    ["Percentil histórico", `${ordinal(day.pct)} de ${day.lookback}`],
    ["Clasificación", m.label],
    ["Vs. promedio 20 días", day.vsAvg20 != null ? fmtSigned(day.vsAvg20, 1, " %") : "—"],
  ];
  return (
    <>
      <div className="flex items-center gap-2 border-b border-white/8 pb-2">
        <span className="size-2.5 shrink-0 rounded-sm" style={{ background: m.color }} />
        <p className="text-[13px] font-semibold text-white">{fmtLongDay(day.date)}</p>
      </div>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-white/55">{k}</dt>
            <dd className="text-right font-medium text-white tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {day.roll ? (
        <p className="mt-2 text-[11px] text-white/60">Cambio de contrato: rango de {day.hours} h del contrato nuevo.</p>
      ) : (
        day.hours != null &&
        day.hours < SHORT_SESSION_HOURS && <p className="mt-2 text-[11px] text-white/60">Sesión abreviada ({day.hours} h de negociación).</p>
      )}
      {mode === "pin" ? (
        <button
          type="button"
          onClick={onOpen}
          className="mt-2.5 flex h-9 w-full items-center justify-center gap-1 rounded-lg bg-white/10 text-xs font-semibold text-white active:bg-white/20"
        >
          Ver detalle <ChevronRight className="size-3.5" />
        </button>
      ) : (
        <p className="mt-2 text-[10px] text-white/45">{mode === "focus" ? "Intro para ver el detalle" : "Clic para ver el detalle"}</p>
      )}
    </>
  );
}

function TreemapCanvas({
  days,
  grouping,
  onOpen,
  className,
  style,
}: {
  days: DayRecord[];
  grouping: Grouping;
  onOpen: (date: string) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [ref, { w, h }] = useSize<HTMLDivElement>();
  const reduce = useReducedMotion();
  const groups = useMemo(() => layout(days, grouping, w, h), [days, grouping, w, h]);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const [tip, setTip] = useState<Tip | null>(null);
  const pointer = useRef<string>("mouse");
  const tipDay = tip ? byDate.get(tip.date) : undefined;

  // A tip for a session that the filter just removed must not linger.
  useEffect(() => {
    if (tip && !byDate.has(tip.date)) setTip(null); // eslint-disable-line react-hooks/set-state-in-effect
  }, [byDate, tip]);

  const local = useCallback(
    (clientX: number, clientY: number) => {
      const r = ref.current?.getBoundingClientRect();
      return r ? { x: clientX - r.left, y: clientY - r.top } : { x: 0, y: 0 };
    },
    [ref],
  );

  const transition = reduce ? { duration: 0 } : { duration: 0.45, ease: [0.2, 0.8, 0.2, 1] as const };
  const tipPos = tip && {
    left: tip.x + 14 + TIP_W <= w ? tip.x + 14 : Math.max(4, tip.x - 14 - TIP_W),
    top: Math.min(Math.max(4, tip.y + 14), Math.max(4, h - TIP_H)),
  };

  return (
    <div
      ref={ref}
      className={cn("relative touch-manipulation overflow-hidden rounded-xl border border-black bg-[#020308] select-none", className)}
      style={style}
      role="group"
      aria-label={`Treemap de ${days.length} sesiones de NQ: tamaño según el rango diario, color según el percentil histórico`}
      onClick={(e) => {
        if (e.target === e.currentTarget) setTip(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setTip(null);
      }}
    >
      <AnimatePresence initial={false}>
        {groups.map((g) =>
          g.header ? (
            <motion.div
              key={`g-${grouping}-${g.key}`}
              className="pointer-events-none absolute top-0 left-0 overflow-hidden rounded-md border border-black bg-[#0b0a1a]"
              initial={{ x: g.x, y: g.y, width: g.w, height: g.h, opacity: 0 }}
              animate={{ x: g.x, y: g.y, width: g.w, height: g.h, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <p className="truncate px-2 text-[11px] leading-5 font-semibold text-white/80" style={{ height: HEADER }}>
                {g.label}
              </p>
            </motion.div>
          ) : null,
        )}
        {groups.flatMap((g) =>
          g.tiles.map((t) => {
            const d = t.item;
            const m = DAY_CLASS[d.cls];
            const full = t.w >= 64 && t.h >= 50;
            const some = t.w >= 34 && t.h >= 22;
            const big = Math.min(26, Math.max(12, Math.sqrt(t.w * t.h) / 6.5));
            const active = tip?.date === d.date;
            return (
              <motion.button
                key={d.date}
                type="button"
                data-day={d.date}
                aria-label={`${fmtDay(d.date)}: rango ${fmtNum(d.range, 1)} puntos, ${ordinal(d.pct)}, volatilidad ${m.label.toLowerCase()}`}
                className="group absolute top-0 left-0 p-px outline-none"
                initial={{ x: t.x, y: t.y, width: t.w, height: t.h, opacity: 0 }}
                animate={{ x: t.x, y: t.y, width: t.w, height: t.h, opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.2 } }}
                transition={transition}
                onPointerDown={(e) => {
                  pointer.current = e.pointerType;
                }}
                onPointerMove={(e) => {
                  if (e.pointerType === "mouse") setTip({ date: d.date, ...local(e.clientX, e.clientY), mode: "hover" });
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") setTip((cur) => (cur?.mode === "hover" ? null : cur));
                }}
                onFocus={(e) => {
                  if (e.currentTarget.matches(":focus-visible")) setTip({ date: d.date, x: t.x + t.w / 2, y: t.y + t.h / 2, mode: "focus" });
                }}
                onBlur={() => setTip((cur) => (cur?.mode === "focus" ? null : cur))}
                onClick={(e) => {
                  const touch = e.detail > 0 && pointer.current !== "mouse";
                  if (!touch) return onOpen(d.date);
                  if (tip?.date === d.date && tip.mode === "pin") return onOpen(d.date);
                  setTip({ date: d.date, ...local(e.clientX, e.clientY), mode: "pin" });
                }}
              >
                <span
                  className={cn(
                    "flex size-full flex-col items-center justify-center overflow-hidden rounded-[3px] text-center text-white transition-[filter,box-shadow] duration-150",
                    "group-hover:brightness-125 group-focus-visible:ring-2 group-focus-visible:ring-white",
                    active && "brightness-125 ring-1 ring-white/80",
                  )}
                  style={{
                    background: m.color,
                    boxShadow:
                      d.cls === "extreme" ? "inset 0 0 0 1px rgba(255,255,255,.35), inset 0 0 24px rgba(255,255,255,.18)" : "inset 0 0 0 1px rgba(0,0,0,.35)",
                  }}
                >
                  {full ? (
                    <>
                      <span className="max-w-full truncate px-1 font-medium text-white/80" style={{ fontSize: Math.max(10, big * 0.48) }}>
                        {t.w >= 110 ? `${fmtWeekday(d.date)} ${fmtShortDay(d.date)}` : fmtShortDay(d.date)}
                      </span>
                      <span className="font-display leading-tight font-semibold tabular-nums" style={{ fontSize: big }}>
                        {fmtNum(d.range, 0)}
                        <span className="ml-0.5 font-sans font-medium text-white/70" style={{ fontSize: Math.max(9, big * 0.42) }}>
                          pts
                        </span>
                      </span>
                      <span className="font-semibold text-white/80 tabular-nums" style={{ fontSize: Math.max(10, big * 0.46) }}>
                        {ordinal(d.pct)}
                      </span>
                    </>
                  ) : some ? (
                    <span className="text-[11px] font-semibold tabular-nums">{fmtNum(d.range, 0)}</span>
                  ) : null}
                </span>
              </motion.button>
            );
          }),
        )}
      </AnimatePresence>

      {tip && tipDay && tipPos && (
        <div
          role={tip.mode === "pin" ? "dialog" : "tooltip"}
          aria-label={`Sesión del ${fmtDay(tipDay.date)}`}
          className={cn(
            "absolute z-10 rounded-xl border border-white/12 bg-[#0c0a1c]/95 p-3 shadow-2xl shadow-black/60 backdrop-blur-md",
            tip.mode === "pin" ? "pointer-events-auto" : "pointer-events-none",
          )}
          style={{ width: TIP_W, left: tipPos.left, top: tipPos.top }}
        >
          <TipCard day={tipDay} mode={tip.mode} onOpen={() => onOpen(tipDay.date)} />
        </div>
      )}
    </div>
  );
}

function DayTable({ days }: { days: DayRecord[] }) {
  return (
    <div className="scrollbar-thin mt-3 max-h-80 overflow-auto rounded-xl border border-white/8">
      <table className="w-full min-w-[640px] text-xs tabular-nums">
        <caption className="sr-only">Sesiones de NQ mostradas en el treemap</caption>
        <thead className="sticky top-0 bg-[#0b0a1a] text-left text-muted">
          <tr>
            {["Fecha", "High", "Low", "Rango", "ATR(14)", "Percentil", "Clase", "Vs. media 20d"].map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...days].reverse().map((d) => (
            <tr key={d.date} className="border-t border-white/5">
              <td className="px-3 py-1.5">{fmtDay(d.date)}</td>
              <td className="px-3 py-1.5">{fmtNum(d.high)}</td>
              <td className="px-3 py-1.5">{fmtNum(d.low)}</td>
              <td className="px-3 py-1.5 font-semibold">{fmtNum(d.range, 2)}</td>
              <td className="px-3 py-1.5">{fmtNum(d.atr, 1)}</td>
              <td className="px-3 py-1.5">{ordinal(d.pct)}</td>
              <td className="px-3 py-1.5">{DAY_CLASS[d.cls].label}</td>
              <td className="px-3 py-1.5">{fmtSigned(d.vsAvg20, 1, " %")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PERIODS: Period[] = [5, 10, 20, 30, 90];

export function VolTreemap({ data, nqSource, className }: { data: VolatilitySnapshot; nqSource?: SourceInfo; className?: string }) {
  const all = data.days;
  const [period, setPeriod] = useState<Period>(90);
  const [grouping, setGrouping] = useState<Grouping>("month");
  const [table, setTable] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const days = useMemo(() => all.slice(-period), [all, period]);
  const last = all[all.length - 1];
  const [wrapRef, { w }] = useSize<HTMLDivElement>();
  // Below xl the treemap gets a height that keeps the average block around 75 px on a side.
  const mobileH = Math.round(Math.min(1400, Math.max(440, (days.length * 5600) / Math.max(w, 300))));

  return (
    <GlassPanel className={cn("flex flex-col", className)} aria-label="Volatility History">
      <PanelHeader
        title="Volatility History"
        subtitle="1 bloque = 1 sesión · tamaño = rango (High − Low) · color = percentil"
        icon={<LayoutGrid />}
      />
      {all.length ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="scrollbar-none -mx-1 max-w-full overflow-x-auto px-1">
              <Segmented<`${Period}`>
                size="sm"
                className="shrink-0 [&_button]:whitespace-nowrap"
                value={`${period}`}
                onChange={(v) => setPeriod(Number(v) as Period)}
                options={PERIODS.map((p) => ({ value: `${p}` as `${Period}`, label: `${p}D` }))}
              />
            </div>
            <Segmented<Grouping>
              size="sm"
              className="shrink-0 [&_button]:whitespace-nowrap"
              value={grouping}
              onChange={setGrouping}
              options={[
                { value: "none", label: "Días" },
                { value: "week", label: "Semanas" },
                { value: "month", label: "Meses" },
              ]}
            />
            <ClassLegend className="xl:ml-auto" />
          </div>
          <div ref={wrapRef} className="flex min-h-0 flex-1 flex-col">
            <TreemapCanvas
              days={days}
              grouping={grouping}
              onOpen={setDetail}
              className="h-[var(--tm-h)] xl:h-auto xl:min-h-[620px] xl:flex-1"
              style={{ "--tm-h": `${mobileH}px` } as React.CSSProperties}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-start justify-between gap-2 text-[11px] text-muted">
            <p className="max-w-3xl leading-relaxed">
              {days.length} sesiones completas{days.length < period ? ` (solo hay ${days.length} con historial suficiente)` : ""}. Última:{" "}
              <span className="text-fg">{fmtDay(last.date)}</span>
              {nqSource?.fetchedAt && <> · datos descargados {fmtClock(nqSource.fetchedAt)}</>}
              {data.session && <> · {data.session.label}</>}. Percentil = rango del día frente a las {last.lookback} sesiones anteriores (incluida).
              {data.nq?.partial && (
                <>
                  {" "}
                  La sesión en curso ({fmtShortDay(data.nq.partial.date)}, {fmtNum(data.nq.partial.range, 0)} pts parciales) no se incluye hasta su cierre.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => setTable((v) => !v)}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 hover:bg-white/5 hover:text-fg"
              aria-expanded={table}
            >
              <Table2 className="size-3.5" /> {table ? "Ocultar tabla" : "Ver tabla de datos"}
            </button>
          </div>
          {table && <DayTable days={days} />}
          <DayDetail days={all} visible={days} date={detail} onDate={setDetail} />
        </>
      ) : (
        <div className="grid min-h-[360px] flex-1 place-items-center rounded-xl border border-dashed border-white/10 bg-[#020308] p-6 text-center">
          <div className="max-w-md space-y-2">
            <KeyRound className="mx-auto size-6 text-[#a78bfa]" />
            <p className="font-medium">Sin historial de NQ</p>
            <p className="text-xs leading-relaxed text-muted">
              {nqSource?.status === "not-configured"
                ? "El treemap necesita datos reales de futuros NQ. Añade DATABENTO_API_KEY (recomendado) o FMP_API_KEY como secreto del Worker en Cloudflare. No se muestran datos de ejemplo."
                : (nqSource?.message ?? "La fuente de NQ no devolvió suficientes sesiones para clasificar la volatilidad.")}
            </p>
          </div>
        </div>
      )}
    </GlassPanel>
  );
}
