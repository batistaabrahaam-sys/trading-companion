"use client";

import { useMemo } from "react";
import * as D from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import type { DayRecord } from "@/lib/volatility/types";
import { cn } from "@/lib/utils";
import { fmtNum, fmtSigned, ordinal } from "./parts";
import { ClassChip, DAY_CLASS, PurpleScale, SHORT_SESSION_HOURS, fmtLongDay } from "./history-meta";

function Row({ k, v, hint }: { k: string; v: React.ReactNode; hint?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-white/5 py-2 text-[13px] last:border-0">
      <dt className="text-muted">
        {k}
        {hint && <span className="block text-[11px] text-muted/70">{hint}</span>}
      </dt>
      <dd className="text-right font-medium text-fg tabular-nums">{v}</dd>
    </div>
  );
}

/** Mean range of the `n` sessions before index `i` of `days`, if there are that many. */
function priorMean(days: DayRecord[], i: number, n: number) {
  if (i < n) return null;
  let s = 0;
  for (let k = i - n; k < i; k++) s += days[k].range;
  return s / n;
}

/**
 * Side sheet with the full record of one session. Right-hand panel on wide
 * screens, bottom sheet on phones. Previous / next walk through every loaded
 * session, not only the visible period.
 */
export function DayDetail({
  days,
  visible,
  date,
  onDate,
}: {
  days: DayRecord[];
  visible: DayRecord[];
  date: string | null;
  onDate: (d: string | null) => void;
}) {
  const i = date ? days.findIndex((d) => d.date === date) : -1;
  const day = i >= 0 ? days[i] : null;
  const rank = useMemo(() => {
    if (!day) return null;
    const sorted = [...visible].sort((a, b) => b.range - a.range);
    const r = sorted.findIndex((d) => d.date === day.date);
    return r >= 0 ? { r: r + 1, of: visible.length } : null;
  }, [day, visible]);

  const vs = (avg: number | null) => (day && avg ? fmtSigned((day.range / avg - 1) * 100, 1, " %") : "—");

  return (
    <D.Root open={!!day} onOpenChange={(o) => !o && onDate(null)}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_.2s_ease-out]" />
        <D.Content
          className={cn(
            "glass glass-strong fixed z-50 flex flex-col overflow-hidden p-0 outline-none",
            "inset-x-2 bottom-2 max-h-[85dvh] rounded-3xl",
            "sm:inset-x-auto sm:top-3 sm:right-3 sm:bottom-3 sm:max-h-none sm:w-[400px]",
            "data-[state=open]:animate-[dialog-in_.28s_cubic-bezier(.2,.8,.2,1)]",
          )}
        >
          {day && (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-white/6 px-5 py-4">
                <div className="min-w-0 space-y-1.5">
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Sesión de NQ</p>
                  <D.Title className="font-display text-base leading-snug font-semibold tracking-tight">{fmtLongDay(day.date)}</D.Title>
                  <D.Description className="sr-only">Detalle de volatilidad de la sesión</D.Description>
                  <ClassChip cls={day.cls} />
                </div>
                <D.Close className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg" aria-label="Cerrar">
                  <X className="size-4" />
                </D.Close>
              </div>
              <div className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-5 py-4">
                <div
                  className="relative overflow-hidden rounded-2xl border border-white/10 p-4"
                  style={{ background: `linear-gradient(135deg, ${DAY_CLASS[day.cls].color}cc, #0b0a1a)` }}
                >
                  <p className="text-xs text-white/70">Daily Range (High − Low)</p>
                  <p className="font-display text-4xl font-semibold tracking-tight text-white tabular-nums">
                    {fmtNum(day.range, 2)}
                    <span className="ml-1 text-base font-medium text-white/70">pts</span>
                  </p>
                  <p className="mt-1 text-xs text-white/75">{fmtNum(day.rangePctOfClose)} % del precio de cierre</p>
                </div>

                <div className="space-y-2">
                  <p className="flex justify-between text-xs">
                    <span className="text-muted">Percentil histórico</span>
                    <span className="font-semibold tabular-nums">
                      {ordinal(day.pct)} <span className="font-normal text-muted">de {day.lookback} sesiones</span>
                    </span>
                  </p>
                  <PurpleScale value={day.pct} label={`Percentil del rango: ${Math.round(day.pct)}`} />
                  <p className="text-[11px] text-muted">{DAY_CLASS[day.cls].hint}.</p>
                </div>

                <dl>
                  <Row k="Apertura" v={fmtNum(day.open)} />
                  <Row k="Máximo (High)" v={fmtNum(day.high)} />
                  <Row k="Mínimo (Low)" v={fmtNum(day.low)} />
                  <Row k="Cierre" v={fmtNum(day.close)} />
                  <Row k="ATR(14) del día" v={day.atr != null ? `${fmtNum(day.atr, 1)} pts` : "—"} />
                  <Row k="Rango / ATR" v={day.atr ? `${fmtNum(day.range / day.atr)}×` : "—"} />
                  <Row k="Vs. promedio 5 días" hint="sesiones anteriores" v={vs(priorMean(days, i, 5))} />
                  <Row k="Vs. promedio 10 días" hint="sesiones anteriores" v={vs(priorMean(days, i, 10))} />
                  <Row
                    k="Vs. promedio 20 días"
                    hint={day.avg20 != null ? `media ${fmtNum(day.avg20, 1)} pts` : undefined}
                    v={fmtSigned(day.vsAvg20, 1, " %")}
                  />
                  <Row k="VXN ese día" v={day.vxn != null ? fmtNum(day.vxn) : "Sin dato"} />
                  {rank && <Row k="Posición en el periodo" v={`${rank.r}.º mayor de ${rank.of}`} />}
                  {day.hours != null && (
                    <Row
                      k="Sesión"
                      hint={day.roll ? "rango medido solo con el contrato nuevo" : undefined}
                      v={
                        day.roll
                          ? `Cambio de contrato · ${day.hours} h`
                          : day.hours < SHORT_SESSION_HOURS
                            ? `Abreviada · ${day.hours} h`
                            : `Completa · ${day.hours} h`
                      }
                    />
                  )}
                </dl>
                <p className="text-[11px] leading-relaxed text-muted">
                  El rango mide cuánto se movió NQ en la sesión, no hacia dónde. Datos de cierre de sesión; no es una recomendación de operar.
                </p>
              </div>
              <div className="flex gap-2 border-t border-white/6 px-5 py-3">
                <button
                  type="button"
                  disabled={i <= 0}
                  onClick={() => onDate(days[i - 1].date)}
                  className="flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-white/5 text-xs font-medium hover:bg-white/10 disabled:opacity-40"
                >
                  <ChevronLeft className="size-4" /> Sesión anterior
                </button>
                <button
                  type="button"
                  disabled={i >= days.length - 1}
                  onClick={() => onDate(days[i + 1].date)}
                  className="flex h-10 flex-1 items-center justify-center gap-1 rounded-xl bg-white/5 text-xs font-medium hover:bg-white/10 disabled:opacity-40"
                >
                  Siguiente <ChevronRight className="size-4" />
                </button>
              </div>
            </>
          )}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
