"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, Grid3x3, KeyRound, Loader2, RefreshCw } from "lucide-react";
import type { MapStock, MarketMapSnapshot, Universe } from "@/lib/market/types";
import { squarifyNested, type Group } from "@/lib/volatility/treemap";
import { GlassPanel, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { SourceStatus, fmtClock, fmtNum, fmtSigned } from "./parts";

/* ------------------------------ data ------------------------------ */

const POLL_MS = 60_000;

function useMarketMap(universe: Universe) {
  const [state, setState] = useState<{ data: MarketMapSnapshot | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const res = await fetch(`/api/market-map?universe=${universe}`, { cache: "no-store" });
      const body = (await res.json()) as MarketMapSnapshot & { error?: string };
      if (!res.ok) throw new Error(body.error || `Error ${res.status}`);
      setState({ data: body, error: null, loading: false });
    } catch (e) {
      setState((s) => ({ ...s, error: e instanceof Error ? e.message : "No se pudo cargar el mapa", loading: false }));
    }
  }, [universe]);
  useEffect(() => {
    let alive = true;
    const run = () => alive && document.visibilityState === "visible" && void load();
    const first = setTimeout(run, 0);
    const t = setInterval(run, POLL_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", run);
    };
  }, [load]);
  return { ...state, reload: load };
}

/* ------------------------------ color ------------------------------ */

/** Diverging scale for the daily change: three red steps, a neutral, three green steps, cut at ±1/±2/±3 %. */
const BINS: { max: number; color: string; label: string }[] = [
  { max: -3, color: "#d63b40", label: "≤ −3 %" },
  { max: -2, color: "#a3393f", label: "−2 %" },
  { max: -1, color: "#6e3a44", label: "−1 %" },
  { max: 1, color: "#3a3f4e", label: "0 %" },
  { max: 2, color: "#2c6a47", label: "+1 %" },
  { max: 3, color: "#2a8f4c", label: "+2 %" },
  { max: Infinity, color: "#2fbf5a", label: "≥ +3 %" },
];
export function changeColor(pct: number) {
  if (pct <= -3) return BINS[0].color;
  if (pct <= -2) return BINS[1].color;
  if (pct <= -1) return BINS[2].color;
  if (pct < 1) return BINS[3].color;
  if (pct < 2) return BINS[4].color;
  if (pct < 3) return BINS[5].color;
  return BINS[6].color;
}

const capFmt = new Intl.NumberFormat("es", { notation: "compact", maximumFractionDigits: 2, style: "currency", currency: "USD" });
const nyFmt = new Intl.DateTimeFormat("es", { timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" });

/* ------------------------------ layout ------------------------------ */

const SECTOR_H = 18;
const INDUSTRY_H = 13;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function build(stocks: MapStock[]) {
  const sectors = new Map<string, Map<string, MapStock[]>>();
  for (const s of stocks) {
    const sec = sectors.get(s.sector) ?? new Map<string, MapStock[]>();
    sectors.set(s.sector, sec);
    const ind = sec.get(s.industry) ?? [];
    sec.set(s.industry, ind);
    ind.push(s);
  }
  const sum = (l: MapStock[]) => l.reduce((a, s) => a + s.cap, 0);
  return [...sectors.entries()]
    .map(([sector, inds]) => ({
      key: sector,
      label: sector,
      total: [...inds.values()].reduce((a, l) => a + sum(l), 0),
      children: [...inds.entries()]
        .map(([industry, list]): Group<MapStock> & { total: number } => ({
          key: `${sector}/${industry}`,
          label: industry,
          total: sum(list),
          items: list.map((s) => ({ value: s.cap, item: s })).sort((a, b) => b.value - a.value),
        }))
        .sort((a, b) => b.total - a.total),
    }))
    .sort((a, b) => b.total - a.total);
}

type Tip = { s: MapStock; x: number; y: number; pinned: boolean };
const TIP_W = 250;
const TIP_H = 200;

/* ------------------------------ component ------------------------------ */

export function MarketMap() {
  const [universe, setUniverse] = useState<Universe>("sp500");
  const [sector, setSector] = useState("all");
  const { data, error, loading, reload } = useMarketMap(universe);
  const stocks = useMemo(() => data?.stocks ?? [], [data]);
  const sectors = useMemo(() => [...new Set(stocks.map((s) => s.sector))].sort(), [stocks]);
  const shown = useMemo(() => (sector === "all" ? stocks : stocks.filter((s) => s.sector === sector)), [stocks, sector]);
  const total = useMemo(() => stocks.reduce((a, s) => a + s.cap, 0), [stocks]);
  const [ref, { w, h }] = useWidth<HTMLDivElement>();
  const tree = useMemo(
    () => (w && h && shown.length ? squarifyNested(build(shown), { x: 0, y: 0, w, h }, { header: SECTOR_H, pad: 2 }, { header: INDUSTRY_H, pad: 1 }) : []),
    [shown, w, h],
  );
  const [tip, setTip] = useState<Tip | null>(null);
  const pointer = useRef("mouse");
  const src = data?.source;
  const up = shown.filter((s) => s.changePct > 0).length;
  const down = shown.filter((s) => s.changePct < 0).length;
  // On narrow screens the whole index gets a taller canvas; one sector at a time keeps blocks readable.
  const heightCls = sector === "all" ? "h-[1100px] sm:h-[640px]" : "h-[720px] sm:h-[640px]";

  const local = (clientX: number, clientY: number) => {
    const r = ref.current?.getBoundingClientRect();
    return r ? { x: clientX - r.left, y: clientY - r.top } : { x: 0, y: 0 };
  };
  const tipPos = tip && {
    left: tip.x + 14 + TIP_W <= w ? tip.x + 14 : Math.max(4, tip.x - 14 - TIP_W),
    top: Math.min(Math.max(4, tip.y + 14), Math.max(4, h - TIP_H)),
  };

  return (
    <GlassPanel aria-label="Mapa de mercado">
      <PanelHeader
        title="Mapa de mercado"
        subtitle="Tamaño = capitalización · color = variación del día frente al cierre anterior"
        icon={<Grid3x3 />}
        action={
          <button
            type="button"
            onClick={() => void reload()}
            disabled={loading}
            className="grid size-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg"
            aria-label="Actualizar mapa"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          </button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented<Universe>
          size="sm"
          className="shrink-0 [&_button]:whitespace-nowrap"
          value={universe}
          onChange={(u) => {
            setUniverse(u);
            setSector("all");
            setTip(null);
          }}
          options={[
            { value: "sp500", label: "S&P 500" },
            { value: "ndx", label: "Nasdaq-100" },
          ]}
        />
        {sectors.length > 1 && (
          <select
            value={sector}
            onChange={(e) => {
              setSector(e.target.value);
              setTip(null);
            }}
            aria-label="Filtrar por sector"
            className="glass-inset h-9 max-w-[220px] rounded-xl bg-transparent px-2 text-xs text-fg outline-none [&>option]:bg-[#0b0d18]"
          >
            <option value="all">Todos los sectores</option>
            {sectors.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
        <ul
          className="flex items-center gap-px overflow-hidden rounded-md text-[10px] font-semibold text-white xl:ml-auto"
          aria-label="Leyenda: variación diaria"
        >
          {BINS.map((b) => (
            <li key={b.label} className="px-1.5 py-1 tabular-nums" style={{ background: b.color }}>
              {b.label}
            </li>
          ))}
        </ul>
      </div>

      {src && src.status !== "ok" && src.status !== "stale" ? (
        <div className="grid min-h-[300px] place-items-center rounded-xl border border-dashed border-white/10 bg-[#020308] p-6 text-center">
          <div className="max-w-md space-y-2">
            <KeyRound className="mx-auto size-6 text-accent" />
            <p className="font-medium">{src.status === "not-configured" ? "Falta la clave de datos de acciones" : "Mapa no disponible"}</p>
            <p className="text-xs leading-relaxed text-muted">
              {src.status === "not-configured" ? (
                <>
                  Añade <code className="rounded bg-white/10 px-1 py-0.5 text-fg">FMP_API_KEY</code> como secreto en Cloudflare → Workers → trading-companion →
                  Settings → Variables and Secrets. La clave solo se usa en el servidor. No se muestran datos de ejemplo.
                </>
              ) : (
                src.message
              )}
            </p>
          </div>
        </div>
      ) : !data && error ? (
        <p className="rounded-xl border border-orange/25 bg-orange/[0.07] px-3 py-2 text-xs text-orange">{error}</p>
      ) : (
        <div
          ref={ref}
          role="group"
          aria-label={`Mapa de ${shown.length} acciones del ${universe === "sp500" ? "S&P 500" : "Nasdaq-100"}`}
          className={cn("relative touch-manipulation overflow-hidden rounded-xl border border-black bg-[#020308] select-none", heightCls)}
          onClick={(e) => e.target === e.currentTarget && setTip(null)}
          onKeyDown={(e) => e.key === "Escape" && setTip(null)}
        >
          {!data && <div className="absolute inset-0 animate-pulse bg-white/[0.03]" aria-busy />}
          {tree.map((sec) => (
            <div key={sec.key}>
              <div
                className="pointer-events-none absolute rounded-sm border border-black bg-[#0d0f1a]"
                style={{ left: sec.x, top: sec.y, width: sec.w, height: sec.h }}
              >
                {sec.header && (
                  <p className="truncate px-1.5 text-[11px] leading-[18px] font-bold tracking-wide text-white/90 uppercase" style={{ height: SECTOR_H }}>
                    {sec.label}
                  </p>
                )}
              </div>
              {sec.children.map((ind) =>
                ind.header ? (
                  <p
                    key={ind.key}
                    className="pointer-events-none absolute truncate px-1 text-[9px] leading-[13px] font-semibold text-white/55 uppercase"
                    style={{ left: ind.x, top: ind.y, width: ind.w, height: INDUSTRY_H }}
                  >
                    {ind.label}
                  </p>
                ) : null,
              )}
              {sec.tiles.map((t) => {
                const s = t.item;
                // Shrink the ticker until it fits the block's width; hide it below 8px rather than truncate it.
                const f = Math.min(30, Math.sqrt(t.w * t.h) / 4.2, (t.w - 4) / (s.symbol.length * 0.68), t.h * 0.6);
                const showSym = f >= 8;
                const pf = Math.min(Math.max(8, f * 0.6), (t.w - 4) / 4.2);
                const showPct = showSym && pf >= 8 && t.h >= f + pf + 4;
                return (
                  <button
                    key={s.symbol}
                    type="button"
                    data-symbol={s.symbol}
                    aria-label={`${s.symbol}, ${s.name}: ${fmtSigned(s.changePct, 2, " %")}`}
                    className="group absolute p-px outline-none"
                    style={{ left: t.x, top: t.y, width: t.w, height: t.h }}
                    onPointerDown={(e) => {
                      pointer.current = e.pointerType;
                    }}
                    onPointerMove={(e) => {
                      if (e.pointerType === "mouse") setTip((cur) => (cur?.pinned ? cur : { s, ...local(e.clientX, e.clientY), pinned: false }));
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === "mouse") setTip((cur) => (cur?.pinned ? cur : null));
                    }}
                    onFocus={(e) => {
                      if (e.currentTarget.matches(":focus-visible")) setTip({ s, x: t.x + t.w / 2, y: t.y + t.h / 2, pinned: false });
                    }}
                    onBlur={() => setTip((cur) => (cur?.pinned ? cur : null))}
                    onClick={(e) => {
                      const p = e.detail > 0 ? local(e.clientX, e.clientY) : { x: t.x + t.w / 2, y: t.y + t.h / 2 };
                      setTip((cur) => (cur?.pinned && cur.s.symbol === s.symbol ? null : { s, ...p, pinned: true }));
                    }}
                  >
                    <span
                      className={cn(
                        "flex size-full flex-col items-center justify-center overflow-hidden text-center leading-none text-white group-hover:brightness-125 group-focus-visible:ring-2 group-focus-visible:ring-white",
                        tip?.s.symbol === s.symbol && "ring-1 ring-white/80 brightness-125",
                      )}
                      style={{ background: changeColor(s.changePct) }}
                    >
                      {showSym && (
                        <span className="max-w-full overflow-hidden px-0.5 font-bold whitespace-nowrap" style={{ fontSize: f }}>
                          {s.symbol}
                        </span>
                      )}
                      {showPct && (
                        <span className="mt-0.5 font-semibold text-white/90 tabular-nums" style={{ fontSize: pf }}>
                          {fmtSigned(s.changePct, 2, "%")}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
          {tip && tipPos && (
            <div
              role={tip.pinned ? "dialog" : "tooltip"}
              aria-label={`${tip.s.symbol}: ${tip.s.name}`}
              className={cn(
                "absolute z-10 rounded-xl border border-white/12 bg-[#0c0d16]/95 p-3 text-xs shadow-2xl shadow-black/60 backdrop-blur-md",
                tip.pinned ? "pointer-events-auto" : "pointer-events-none",
              )}
              style={{ width: TIP_W, left: tipPos.left, top: tipPos.top }}
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-white/8 pb-2">
                <p className="text-sm font-bold text-white">{tip.s.symbol}</p>
                <p className="font-semibold tabular-nums" style={{ color: tip.s.changePct > 0 ? "#4ade80" : tip.s.changePct < 0 ? "#f87171" : "#cbd5e1" }}>
                  {fmtSigned(tip.s.changePct, 2, " %")}
                </p>
              </div>
              <p className="mt-1.5 truncate text-white/80">{tip.s.name}</p>
              <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                {[
                  ["Precio", `${fmtNum(tip.s.price)} $`],
                  ["Capitalización", capFmt.format(tip.s.cap)],
                  ["Peso en el mapa", `${fmtNum((tip.s.cap / total) * 100)} %`],
                  ["Sector", tip.s.sector],
                  ["Industria", tip.s.industry],
                ].map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-white/55">{k}</dt>
                    <dd className="text-right font-medium break-words text-white tabular-nums">{v}</dd>
                  </div>
                ))}
              </dl>
              {tip.pinned ? (
                <a
                  href={`https://www.tradingview.com/symbols/${encodeURIComponent(tip.s.symbol.replace("-", "."))}/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 flex h-9 items-center justify-center gap-1 rounded-lg bg-white/10 font-semibold text-white hover:bg-white/15"
                >
                  Ver gráfico en TradingView <ExternalLink className="size-3.5" />
                </a>
              ) : (
                <p className="mt-2 text-[10px] text-white/45">Clic para fijar y abrir el gráfico</p>
              )}
            </div>
          )}
        </div>
      )}

      {data && src && (src.status === "ok" || src.status === "stale") && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
          <p className="leading-relaxed">
            {shown.length} acciones · <span className="text-[#4ade80]">{up} suben</span> · <span className="text-[#f87171]">{down} bajan</span>
            {data.quoteTime && <> · última cotización {nyFmt.format(new Date(data.quoteTime))} (Nueva York)</>} · descargado {fmtClock(src.fetchedAt)} ·{" "}
            {src.name}
            {data.missing.length > 0 && (
              <>
                {" "}
                · {data.missing.length} sin cotización ({data.missing.slice(0, 5).join(", ")}
                {data.missing.length > 5 ? "…" : ""})
              </>
            )}
            . Puede tener retraso según el plan del proveedor.
          </p>
          <SourceStatus status={src.status} />
        </div>
      )}
    </GlassPanel>
  );
}
