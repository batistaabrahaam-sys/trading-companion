"use client";

import { Activity, Gauge, MoveVertical } from "lucide-react";
import { useVolatility } from "@/lib/volatility/client";
import { LevelBadge, PercentileMeter, SourceStatus, fmtDay, fmtNum, fmtSigned, ordinal } from "@/components/modules/volatility/parts";
import { Skeleton } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { WidgetFrame } from "../widget-frame";

export function VolatilityWidget() {
  const { data, loading, error } = useVolatility();
  const vxn = data?.vxn;
  const nq = data?.nq;
  const nqSrc = data?.sources.find((s) => s.id !== "cboe-vxn");
  const worst = data?.sources.find((s) => s.status === "stale" || s.status === "unavailable");

  return (
    <WidgetFrame title="NQ Volatility Monitor" icon={<Gauge />} href="/app/volatility" subtitle={data?.state ? undefined : "VXN · ATR(14) · rango diario"}>
      {!data ? (
        loading ? (
          <div className="space-y-3">
            <Skeleton className="h-8 w-40 rounded-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : (
          <p className="text-sm text-muted">{error ?? "Sin datos de volatilidad."}</p>
        )
      ) : (
        <div className="flex flex-1 flex-col gap-3">
          {data.state && (
            <div className="space-y-2">
              <LevelBadge level={data.state.level} />
              <PercentileMeter value={data.state.pct} label="Percentil combinado de volatilidad" />
            </div>
          )}
          <dl className="grid grid-cols-3 gap-2 text-center">
            <div className="glass-inset rounded-xl p-2">
              <dt className="flex items-center justify-center gap-1 text-[10px] text-muted">
                <Gauge className="size-3" /> VXN
              </dt>
              <dd className="font-display text-lg font-semibold tabular-nums">{fmtNum(vxn?.close)}</dd>
              <dd className={cn("text-[10.5px] tabular-nums", (vxn?.changePct ?? 0) > 0 ? "text-orange" : "text-cyan")}>{fmtSigned(vxn?.changePct, 1, " %")}</dd>
            </div>
            <div className="glass-inset rounded-xl p-2">
              <dt className="flex items-center justify-center gap-1 text-[10px] text-muted">
                <Activity className="size-3" /> ATR(14)
              </dt>
              <dd className="font-display text-lg font-semibold tabular-nums">{fmtNum(nq?.atr, 0)}</dd>
              <dd className="text-[10.5px] text-muted tabular-nums">{nq ? `${fmtNum(nq.atrRatio)}× media` : "sin fuente"}</dd>
            </div>
            <div className="glass-inset rounded-xl p-2">
              <dt className="flex items-center justify-center gap-1 text-[10px] text-muted">
                <MoveVertical className="size-3" /> Rango
              </dt>
              <dd className="font-display text-lg font-semibold tabular-nums">{fmtNum(nq?.range, 0)}</dd>
              <dd className="text-[10.5px] text-muted tabular-nums">{nq ? ordinal(nq.rangePct) : "sin fuente"}</dd>
            </div>
          </dl>
          <p className="mt-auto flex flex-wrap items-center gap-x-2 text-[10.5px] text-muted">
            <span>Cboe{nq && nqSrc ? ` · ${nqSrc.id === "fmp" ? "FMP" : "Databento"}` : ""} · cierre {fmtDay(vxn?.date ?? nq?.date)}</span>
            {worst && <SourceStatus status={worst.status} />}
            {nqSrc?.status === "not-configured" && <span>NQ sin configurar</span>}
          </p>
        </div>
      )}
    </WidgetFrame>
  );
}
