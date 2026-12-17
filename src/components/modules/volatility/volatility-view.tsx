"use client";

import { useEffect, useState } from "react";
import { Activity, CandlestickChart, ExternalLink, Gauge, Info, KeyRound, Lightbulb, Loader2, MoveVertical, RefreshCw, Ruler } from "lucide-react";
import { REFRESH_COOLDOWN_MS, useVolatility } from "@/lib/volatility/client";
import type { VolatilitySnapshot } from "@/lib/volatility/types";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { ErrorState, GlassPanel, PanelHeader, Skeleton } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { LEVEL_META, LevelBadge, PercentileMeter, SourceStatus, fmtClock, fmtDay, fmtNum, fmtSigned, ordinal } from "./parts";
import { VolChart } from "./vol-chart";
import { VolTreemap } from "./vol-treemap";
import { MarketMap } from "./market-map";
import { ClassChip, meanRange } from "./history-meta";

function Stat({
  label,
  value,
  unit,
  sub,
  pct,
  icon,
  missing,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: React.ReactNode;
  pct?: number | null;
  icon: React.ReactNode;
  missing?: string;
}) {
  return (
    <GlassPanel as="article" className="flex flex-col gap-3" aria-label={label}>
      <div className="flex items-center gap-2 text-xs text-muted [&_svg]:size-4 [&_svg]:text-accent">
        {icon}
        {label}
      </div>
      {missing ? (
        <p className="text-sm text-muted">{missing}</p>
      ) : (
        <>
          <p className="font-display text-3xl font-semibold tracking-tight tabular-nums">
            {value}
            {unit && <span className="ml-1 text-base font-medium text-muted">{unit}</span>}
          </p>
          {sub && <div className="-mt-1 text-xs text-muted">{sub}</div>}
          {pct !== undefined && <PercentileMeter value={pct} label={`${label}: percentil del último año`} />}
        </>
      )}
    </GlassPanel>
  );
}

function useCooldown(last: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(t);
  }, []);
  return now - last < REFRESH_COOLDOWN_MS;
}

function Hero({ data, compact }: { data: VolatilitySnapshot; compact?: boolean }) {
  const st = data.state;
  if (!st) return null;
  const m = LEVEL_META[st.level];
  return (
    <GlassPanel className="relative overflow-hidden" aria-label="Estado de volatilidad">
      <div className={cn("pointer-events-none absolute -top-24 -right-16 size-64 rounded-full opacity-40 blur-3xl", m.bg)} />
      <div className={cn("relative flex flex-col gap-5", !compact && "md:flex-row md:items-center md:justify-between")}>
        <div className="space-y-2">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-muted uppercase">Entorno de volatilidad NQ</p>
          <LevelBadge level={st.level} className="h-10 px-4 text-sm [&_svg]:size-4" />
          <p className="max-w-xl text-xs text-muted">
            Percentil combinado {ordinal(st.pct)} ({st.basis.map((b) => (b === "vxn" ? "VXN implícita" : "ATR(14) realizado")).join(" + ")}) frente al último
            año. Baja = tercio inferior, Alta = tercio superior.
          </p>
        </div>
        <div className={cn("w-full", !compact && "md:max-w-xs")}>
          <PercentileMeter value={st.pct} label="Percentil combinado de volatilidad" />
        </div>
      </div>
    </GlassPanel>
  );
}

function Metric({ label, value, unit, sub, className }: { label: string; value: React.ReactNode; unit?: string; sub?: React.ReactNode; className?: string }) {
  return (
    <GlassPanel as="article" className={cn("flex min-w-0 flex-col gap-1 p-3.5 sm:p-4", className)} aria-label={label}>
      <p className="truncate text-[11px] font-medium text-muted">{label}</p>
      <p className="font-display text-2xl font-semibold tracking-tight tabular-nums">
        {value}
        {unit && <span className="ml-1 text-sm font-medium text-muted">{unit}</span>}
      </p>
      {sub && <div className="text-[11px] leading-snug text-muted">{sub}</div>}
    </GlassPanel>
  );
}

/** Top strip of the Volatility History module: the latest complete session against its recent averages. */
function HistoryMetrics({ data }: { data: VolatilitySnapshot }) {
  const days = data.days;
  const last = days[days.length - 1];
  const avg = (n: number) => (days.length >= n ? meanRange(days.slice(-n)) : null);
  const vs = (a: number | null) => (last && a ? <>Último {fmtSigned((last.range / a - 1) * 100, 0, " %")}</> : "Requiere NQ");
  const vxn = data.vxn;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6 [&>*]:min-w-0" aria-label="Resumen de volatilidad">
      <Metric
        label="Daily Range actual"
        value={fmtNum(last?.range, 1)}
        unit={last ? "pts" : undefined}
        sub={
          last ? (
            <>
              {fmtDay(last.date)} · {ordinal(last.pct)}
              {data.nq?.partial && <span className="block">En curso: {fmtNum(data.nq.partial.range, 0)} pts (parcial)</span>}
            </>
          ) : (
            "Requiere la fuente de NQ"
          )
        }
      />
      {[5, 10, 20].map((n) => (
        <Metric key={n} label={`Promedio ${n} días`} value={fmtNum(avg(n), 1)} unit={avg(n) != null ? "pts" : undefined} sub={vs(avg(n))} />
      ))}
      <Metric
        label="VXN actual"
        value={fmtNum(vxn?.close)}
        sub={
          vxn ? (
            <span className={cn("font-semibold", (vxn.changePct ?? 0) > 0 ? "text-orange" : (vxn.changePct ?? 0) < 0 ? "text-cyan" : "text-fg")}>
              {fmtSigned(vxn.changePct, 2, " %")}
            </span>
          ) : (
            "No disponible"
          )
        }
      />
      <Metric
        label="Clasificación"
        value={last ? <ClassChip cls={last.cls} className="h-7 px-2.5 text-xs" /> : data.state ? <LevelBadge level={data.state.level} size="sm" /> : "—"}
        sub={
          data.state ? (
            <>
              Entorno {LEVEL_META[data.state.level].short.toLowerCase()} · {ordinal(data.state.pct)} combinado
            </>
          ) : (
            "Sin datos"
          )
        }
      />
    </div>
  );
}

export function VolatilityView() {
  const { data, loading, error, refresh, lastRequest } = useVolatility();
  const cooling = useCooldown(lastRequest);
  const vxn = data?.vxn;
  const nq = data?.nq;
  const vxnSrc = data?.sources.find((s) => s.id === "cboe-vxn");
  const nqSrc = data?.sources.find((s) => s.id !== "cboe-vxn");

  return (
    <div>
      <PageHeader
        eyebrow="NQ Volatility Monitor"
        title="Volatilidad de NQ"
        description="VXN, ATR(14) y rango diario de NQ comparados con su propio último año. Describe cuánto se mueve el mercado, nunca hacia dónde."
        actions={
          <Button
            variant="glass"
            onClick={() => void refresh()}
            disabled={loading || cooling}
            title={cooling ? "Espera un minuto entre actualizaciones" : undefined}
          >
            {loading ? <Loader2 className="animate-spin" /> : <RefreshCw />} Actualizar
          </Button>
        }
      />

      {!data && loading && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4" aria-busy>
          <Skeleton className="h-36 rounded-3xl md:col-span-2 xl:col-span-4" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 rounded-3xl" />
          ))}
        </div>
      )}
      {!data && error && (
        <GlassPanel>
          <ErrorState message={error} onRetry={() => void refresh()} />
        </GlassPanel>
      )}

      {data && (
        <div className="space-y-4">
          {error && (
            <p role="status" className="rounded-xl border border-orange/25 bg-orange/[0.07] px-3 py-2 text-xs text-orange">
              No se pudo actualizar ({error}). Mostrando los últimos datos recibidos.
            </p>
          )}
          {nqSrc?.status === "not-configured" && (
            <div role="status" className="flex gap-3 rounded-2xl border border-accent/20 bg-accent/[0.06] p-3.5 text-sm">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" />
              <div className="space-y-1">
                <p className="font-medium">Falta la fuente de datos de NQ</p>
                <p className="text-xs leading-relaxed text-muted">
                  El VXN ya funciona (Cboe, sin clave). Para el ATR(14) y el rango diario de NQ añade en el servidor{" "}
                  <code className="rounded bg-white/10 px-1 py-0.5 text-fg">DATABENTO_API_KEY</code> (recomendado, datos oficiales de CME) o{" "}
                  <code className="rounded bg-white/10 px-1 py-0.5 text-fg">FMP_API_KEY</code> en Cloudflare → Workers → trading-companion → Settings →
                  Variables and Secrets.
                </p>
              </div>
            </div>
          )}

          <MarketMap />

          <HistoryMetrics data={data} />

          <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,1fr)] [&>*]:min-w-0">
            <VolTreemap data={data} nqSource={nqSrc} />
            <div className="space-y-4">
              <Hero data={data} compact />

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-1 [&>*]:min-w-0">
                <Stat
                  label="VXN"
                  icon={<Gauge />}
                  value={fmtNum(vxn?.close)}
                  missing={vxn ? undefined : (vxnSrc?.message ?? "VXN no disponible")}
                  sub={
                    vxn && (
                      <span className="flex flex-wrap gap-x-2">
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            (vxn.changePct ?? 0) > 0 ? "text-orange" : (vxn.changePct ?? 0) < 0 ? "text-cyan" : "text-fg",
                          )}
                        >
                          {fmtSigned(vxn.change)} ({fmtSigned(vxn.changePct, 2, " %")})
                        </span>
                        <span>
                          cierre {fmtDay(vxn.date)} · {ordinal(vxn.pct)}
                        </span>
                      </span>
                    )
                  }
                  pct={vxn?.pct ?? null}
                />
                <Stat
                  label="ATR(14) de NQ"
                  icon={<Activity />}
                  value={fmtNum(nq?.atr, 1)}
                  unit="pts"
                  missing={nq ? undefined : (nqSrc?.message ?? "Datos de NQ no disponibles")}
                  sub={
                    nq && (
                      <span>
                        {fmtNum(nq.atrRatio)}× su media anual · {ordinal(nq.atrPct)}
                      </span>
                    )
                  }
                  pct={nq?.atrPct ?? null}
                />
                <Stat
                  label="Rango diario de NQ"
                  icon={<MoveVertical />}
                  value={fmtNum(nq?.range, 1)}
                  unit="pts"
                  missing={nq ? undefined : "Requiere la fuente de NQ"}
                  sub={
                    nq && (
                      <span>
                        {fmtNum(nq.rangePctOfClose)} % del precio · {fmtDay(nq.date)} · {ordinal(nq.rangePct)}
                        {nq.partial && (
                          <span className="block text-[11px]">
                            Sesión en curso ({fmtDay(nq.partial.date)}): {fmtNum(nq.partial.range, 1)} pts parciales, no se usan en los percentiles.
                          </span>
                        )}
                      </span>
                    )
                  }
                  pct={nq?.rangePct ?? null}
                />
                <GlassPanel as="article" className="flex flex-col gap-3" aria-label="ATR actual frente a su promedio">
                  <div className="flex items-center gap-2 text-xs text-muted [&_svg]:size-4 [&_svg]:text-accent">
                    <Ruler />
                    ATR actual vs. promedio anual
                  </div>
                  {nq ? (
                    <>
                      <p className="font-display text-3xl font-semibold tracking-tight tabular-nums">{fmtSigned((nq.atrRatio - 1) * 100, 0, " %")}</p>
                      <div className="space-y-2 text-xs">
                        {[
                          { k: "Actual", v: nq.atr, cls: "bg-accent" },
                          { k: "Promedio 1 año", v: nq.atrAvg, cls: "bg-white/30" },
                        ].map((r) => (
                          <div key={r.k} className="space-y-1">
                            <div className="flex justify-between text-muted">
                              <span>{r.k}</span>
                              <span className="text-fg tabular-nums">{fmtNum(r.v, 1)} pts</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-white/[0.06]">
                              <div
                                className={cn("h-full rounded-full", r.cls)}
                                style={{ width: `${Math.min(100, (r.v / Math.max(nq.atr, nq.atrAvg)) * 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                      <p className="text-[11px] text-muted">Último rango = {fmtNum(nq.rangeVsAtr)}× el ATR.</p>
                    </>
                  ) : (
                    <p className="text-sm text-muted">Requiere la fuente de NQ</p>
                  )}
                </GlassPanel>
              </div>
            </div>
          </div>

          <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] [&>*]:min-w-0">
            <VolChart data={data} />
            <GlassPanel aria-label="Interpretación">
              <PanelHeader title="Qué significa" subtitle="Lectura automática de los datos, sin predicciones" icon={<Lightbulb />} />
              {data.interpretation.length ? (
                <ul className="space-y-2.5">
                  {data.interpretation.map((t, i) => (
                    <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-fg/85">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-accent" />
                      {t}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">No hay datos suficientes para interpretar.</p>
              )}
              <p className="mt-4 flex gap-2 rounded-xl bg-white/[0.03] p-2.5 text-[11px] leading-relaxed text-muted">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Material informativo. La volatilidad mide la amplitud del movimiento, no su dirección; no es una recomendación de operar.
              </p>
            </GlassPanel>
          </div>

          <GlassPanel aria-label="Fuentes de datos">
            <PanelHeader
              title="Fuentes de datos"
              subtitle={`Consultado ${fmtClock(data.generatedAt)} · se actualiza cada 15 min mientras la app está abierta`}
              icon={<CandlestickChart />}
            />
            <ul className="grid gap-3 md:grid-cols-2">
              {data.sources.map((s) => (
                <li key={s.id} className="glass-inset space-y-1 rounded-xl p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-fg hover:text-accent">
                      {s.name} <ExternalLink className="size-3" />
                    </a>
                    <SourceStatus status={s.status} className="shrink-0" />
                  </div>
                  <p className="text-muted">{s.kind}</p>
                  {s.lastDate && (
                    <p className="text-muted">
                      Último dato: <span className="text-fg">{fmtDay(s.lastDate)}</span> · descargado {fmtClock(s.fetchedAt)}
                    </p>
                  )}
                  {s.status === "stale" && !s.message && <p className="text-orange">Los datos tienen más de dos sesiones de antigüedad.</p>}
                  {s.message && <p className={s.status === "not-configured" ? "text-muted" : "text-orange"}>{s.message}</p>}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[11px] text-muted">
              Los datos son de cierre diario, no en tiempo real. Los percentiles comparan con las últimas {vxn?.lookback ?? 252} sesiones.
            </p>
          </GlassPanel>
        </div>
      )}
    </div>
  );
}
