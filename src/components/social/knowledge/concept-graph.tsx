"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import {
  type Concept,
  type ConceptGraph,
  LEVEL_LABEL,
} from "@/lib/social/knowledge";
import { cn } from "@/lib/utils";
import { conceptFamily, FAMILY_DOT, FAMILY_LABEL } from "./knowledge-bits";

const W = 760;
const H = 540;
const FAMILY_HOME = {
  structure: { x: W * 0.38, y: H * 0.42 },
  plan: { x: W * 0.74, y: H * 0.5 },
  mind: { x: W * 0.62, y: H * 0.82 },
} as const;
const FAMILY_FILL = {
  structure: "fill-accent",
  plan: "fill-emerald",
  mind: "fill-violet",
} as const;

interface Pos {
  x: number;
  y: number;
}

/**
 * Deterministic force layout: the same graph always gets the same picture, computed once
 * (a few dozen nodes, so a few hundred iterations take a couple of milliseconds).
 */
function layout(g: ConceptGraph): Map<string, Pos> {
  const nodes = [...g.concepts].sort((a, b) => a.slug.localeCompare(b.slug));
  const idx = new Map(nodes.map((n, i) => [n.id, i]));
  const p = nodes.map((n, i) => {
    const home = FAMILY_HOME[conceptFamily(n.topic)];
    const a = (i / nodes.length) * Math.PI * 2;
    return { x: home.x + Math.cos(a) * 60, y: home.y + Math.sin(a) * 60 };
  });
  const v = nodes.map(() => ({ x: 0, y: 0 }));
  const links = g.links
    .map((l) => [idx.get(l.from_id), idx.get(l.to_id)] as const)
    .filter(
      (l): l is readonly [number, number] => l[0] != null && l[1] != null,
    );
  for (let it = 0; it < 420; it++) {
    const t = 1 - it / 420;
    const f = nodes.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = p[i].x - p[j].x;
        const dy = p[i].y - p[j].y;
        const d2 = Math.max(dx * dx + dy * dy, 64);
        const k = 7800 / d2;
        const d = Math.sqrt(d2);
        f[i].x += (dx / d) * k;
        f[i].y += (dy / d) * k;
        f[j].x -= (dx / d) * k;
        f[j].y -= (dy / d) * k;
      }
    for (const [a, b] of links) {
      const dx = p[b].x - p[a].x;
      const dy = p[b].y - p[a].y;
      const d = Math.max(Math.hypot(dx, dy), 1);
      const k = (d - 100) * 0.04;
      f[a].x += (dx / d) * k;
      f[a].y += (dy / d) * k;
      f[b].x -= (dx / d) * k;
      f[b].y -= (dy / d) * k;
    }
    nodes.forEach((n, i) => {
      const home = FAMILY_HOME[conceptFamily(n.topic)];
      f[i].x += (home.x - p[i].x) * 0.012;
      f[i].y += (home.y - p[i].y) * 0.012;
      v[i].x = (v[i].x + f[i].x) * 0.82;
      v[i].y = (v[i].y + f[i].y) * 0.82;
      const step = Math.min(Math.hypot(v[i].x, v[i].y), 18 * t + 1);
      const len = Math.hypot(v[i].x, v[i].y) || 1;
      p[i].x = Math.min(W - 70, Math.max(70, p[i].x + (v[i].x / len) * step));
      p[i].y = Math.min(H - 34, Math.max(26, p[i].y + (v[i].y / len) * step));
    });
  }
  return new Map(nodes.map((n, i) => [n.id, p[i]]));
}

const radius = (c: Concept) => 7 + Math.min(c.entries_count, 10) * 0.6;

function MapView({
  graph,
  active,
  setActive,
  highlight,
}: {
  graph: ConceptGraph;
  active: string | null;
  setActive: (id: string | null) => void;
  highlight: string | null;
}) {
  const pos = useMemo(() => layout(graph), [graph]);
  const near = useMemo(() => {
    if (!active) return null;
    const s = new Set([active]);
    for (const l of graph.links) {
      if (l.from_id === active) s.add(l.to_id);
      if (l.to_id === active) s.add(l.from_id);
    }
    return s;
  }, [active, graph]);

  return (
    <div className="scrollbar-thin -mx-1 overflow-x-auto px-1">
      <p className="mb-1 text-[11px] text-muted sm:hidden">
        Desliza el mapa para verlo entero, o usa la vista Lista.
      </p>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[620px] select-none"
        role="group"
        aria-label="Mapa de conceptos de trading"
        data-testid="concept-map"
      >
        <defs>
          <marker
            id="kg-arrow"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0 0 L10 5 L0 10 z" className="fill-muted" />
          </marker>
        </defs>
        <g>
          {graph.links.map((l) => {
            const a = pos.get(l.from_id);
            const b = pos.get(l.to_id);
            const to = graph.byId.get(l.to_id);
            if (!a || !b || !to) return null;
            const d = Math.max(Math.hypot(b.x - a.x, b.y - a.y), 1);
            const r = radius(to) + 3;
            const ex = b.x - ((b.x - a.x) / d) * r;
            const ey = b.y - ((b.y - a.y) / d) * r;
            const on = !!near && (l.from_id === active || l.to_id === active);
            return (
              <line
                key={l.from_id + l.to_id}
                x1={a.x}
                y1={a.y}
                x2={ex}
                y2={ey}
                className={cn(
                  "stroke-muted transition-opacity",
                  near && !on ? "opacity-10" : on ? "opacity-90" : "opacity-45",
                )}
                strokeWidth={on ? 1.8 : 1.2}
                strokeDasharray={
                  l.relation === "part_of"
                    ? "5 4"
                    : l.relation === "related"
                      ? "1.5 4"
                      : undefined
                }
                markerEnd={
                  l.relation === "leads_to" ? "url(#kg-arrow)" : undefined
                }
              />
            );
          })}
        </g>
        <g>
          {graph.concepts.map((c) => {
            const p = pos.get(c.id);
            if (!p) return null;
            const fam = conceptFamily(c.topic);
            const dim = near && !near.has(c.id);
            const r = radius(c);
            const isActive = active === c.id || highlight === c.id;
            return (
              <g
                key={c.id}
                transform={`translate(${p.x} ${p.y})`}
                className={cn(
                  "cursor-pointer outline-none transition-opacity [&:focus-visible>circle:first-child]:stroke-fg",
                  dim ? "opacity-25" : "opacity-100",
                )}
                tabIndex={0}
                role="button"
                aria-pressed={active === c.id}
                aria-label={`${c.name}. ${LEVEL_LABEL[c.level]}`}
                onMouseEnter={() => setActive(c.id)}
                onFocus={() => setActive(c.id)}
                onClick={() => setActive(c.id)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setActive(null);
                }}
                data-testid={`concept-node-${c.slug}`}
              >
                <circle
                  r={r + 6}
                  className="fill-transparent stroke-transparent"
                  strokeWidth={2}
                />
                <circle
                  r={r}
                  className={cn(
                    FAMILY_FILL[fam],
                    isActive ? "stroke-fg" : "stroke-bg",
                  )}
                  strokeWidth={isActive ? 2.5 : 2}
                />
                <text
                  y={r + 13}
                  textAnchor="middle"
                  className="fill-fg text-[11.5px] font-medium"
                  style={{
                    paintOrder: "stroke",
                    stroke: "rgb(var(--bg))",
                    strokeWidth: 3.5,
                  }}
                >
                  {c.name.length > 26 ? c.name.slice(0, 24) + "…" : c.name}
                </text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}

function ListView({
  graph,
  setActive,
  active,
}: {
  graph: ConceptGraph;
  active: string | null;
  setActive: (id: string) => void;
}) {
  const groups = (["structure", "plan", "mind"] as const).map((f) => ({
    f,
    items: graph.concepts.filter((c) => conceptFamily(c.topic) === f),
  }));
  return (
    <div className="space-y-3" data-testid="concept-list">
      {groups.map((g) => (
        <section key={g.f}>
          <h3 className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
            <span
              className={cn("size-2 rounded-full", FAMILY_DOT[g.f])}
              aria-hidden
            />
            {FAMILY_LABEL[g.f]}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {g.items.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={active === c.id}
                onClick={() => setActive(c.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[12px] transition",
                  active === c.id
                    ? "border-accent/50 bg-accent/12 text-fg"
                    : "border-white/10 text-fg/85 hover:text-fg",
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** The concept map with a details strip for the concept under the pointer or focus. */
export default function ConceptGraphPanel({
  graph,
  highlight,
  onFilter,
}: {
  graph: ConceptGraph;
  highlight: string | null;
  onFilter: (id: string) => void;
}) {
  const [view, setView] = useState<"map" | "list">("map");
  const [active, setActive] = useState<string | null>(highlight);
  const c = active ? graph.byId.get(active) : undefined;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted"
          aria-hidden
        >
          {(["structure", "plan", "mind"] as const).map((f) => (
            <span key={f} className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", FAMILY_DOT[f])} />
              {FAMILY_LABEL[f]}
            </span>
          ))}
          <span>→ lleva a</span>
          <span>╌ forma parte de</span>
          <span>┈ relacionado</span>
        </div>
        <Segmented
          size="sm"
          value={view}
          onChange={setView}
          options={[
            { value: "map", label: "Mapa" },
            { value: "list", label: "Lista" },
          ]}
        />
      </div>
      {view === "map" ? (
        <MapView
          graph={graph}
          active={active}
          setActive={setActive}
          highlight={highlight}
        />
      ) : (
        <ListView graph={graph} active={active} setActive={setActive} />
      )}
      <div
        className="glass-inset min-h-[76px] rounded-2xl p-3"
        aria-live="polite"
        data-testid="concept-details"
      >
        {c ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <p className="text-[13.5px] font-semibold">
                {c.name}{" "}
                <span className="text-[11px] font-normal text-muted">
                  · {LEVEL_LABEL[c.level]} · {c.entries_count}{" "}
                  {c.entries_count === 1 ? "aportación" : "aportaciones"}
                </span>
              </p>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-fg/80">
                {c.summary}
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onFilter(c.id)}
                data-testid="concept-filter"
              >
                <Filter /> Ver aportaciones
              </Button>
              <Button size="sm" variant="glass" asChild>
                <Link
                  href={`/app/social/knowledge/c/${c.slug}`}
                  data-testid="concept-open"
                >
                  Abrir <ArrowRight />
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-[12.5px] text-muted">
            Pasa el cursor o toca un concepto para ver qué es y cómo se conecta
            con los demás.
          </p>
        )}
      </div>
    </div>
  );
}
