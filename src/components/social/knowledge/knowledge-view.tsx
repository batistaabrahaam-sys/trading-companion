"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Bookmark,
  Loader2,
  Network,
  Plus,
  Search,
  SearchX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  Skeleton,
} from "@/components/ui/panel";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  type KnowledgeFilter,
  type KnowledgeKind,
  matchConcepts,
  useConceptGraph,
  useKnowledgeSearch,
} from "@/lib/social/knowledge";
import { SOCIAL_TOPICS } from "@/lib/social/topics";
import { cn } from "@/lib/utils";
import { EntryCard, EntryListSkeleton } from "./knowledge-bits";
import { KnowledgeFormDialog } from "./knowledge-form";

// the map is only downloaded and laid out when someone opens it
const ConceptGraphPanel = dynamic(() => import("./concept-graph"), {
  ssr: false,
  loading: () => <Skeleton className="h-[360px] rounded-2xl" />,
});

type KindTab = "all" | KnowledgeKind;
const KINDS = new Set(["guide", "resource", "question"]);

export function KnowledgeView() {
  const params = useSearchParams();
  const graph = useConceptGraph();
  const [now] = useState(Date.now);
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<KindTab>(() => {
    const k = params.get("kind");
    return k && KINDS.has(k) ? (k as KnowledgeKind) : "all";
  });
  const [conceptSlug, setConceptSlug] = useState<string | null>(
    params.get("concept"),
  );
  const [topic, setTopic] = useState<string | null>(null);
  const [sort, setSort] = useState<KnowledgeFilter["sort"]>("recent");
  const [saved, setSaved] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);

  const concept = conceptSlug ? graph.data?.bySlug.get(conceptSlug) : undefined;
  const filter: KnowledgeFilter = {
    q,
    kind: kind === "all" ? null : kind,
    concept: concept?.id ?? null,
    topic,
    sort,
    saved,
  };
  // wait for the graph when filtering by a concept from the URL
  const list = useKnowledgeSearch(filter, !conceptSlug || !!graph.data);
  const items = list.data?.pages.flat() ?? [];
  const suggestions =
    graph.data && q
      ? matchConcepts(graph.data, q)
          .filter((c) => c.id !== concept?.id)
          .slice(0, 5)
      : [];
  const filtered = !!(q || concept || topic || saved || kind !== "all");

  return (
    <div className="space-y-4" data-testid="knowledge">
      <GlassPanel level="subtle" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
              <Network className="size-5 text-accent" /> Knowledge
            </h1>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Guías, recursos y preguntas conectados por conceptos. Busca una
              idea y encuentra todo lo relacionado.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant={mapOpen ? "outline" : "ghost"}
              aria-expanded={mapOpen}
              onClick={() => setMapOpen((v) => !v)}
              data-testid="toggle-map"
            >
              <Network /> {mapOpen ? "Ocultar mapa" : "Mapa de conceptos"}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setCreating(true)}
              data-testid="knowledge-new"
            >
              <Plus /> Aportar
            </Button>
          </div>
        </div>
        {mapOpen ? (
          graph.isError ? (
            <ErrorState
              message={socialErrorMessage(graph.error)}
              onRetry={() => void graph.refetch()}
            />
          ) : graph.data ? (
            <ConceptGraphPanel
              graph={graph.data}
              highlight={concept?.id ?? null}
              onFilter={(id) => {
                setConceptSlug(graph.data.byId.get(id)?.slug ?? null);
                setMapOpen(false);
              }}
            />
          ) : (
            <Skeleton className="h-[360px] rounded-2xl" />
          )
        ) : null}
      </GlassPanel>

      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Busca un concepto o una idea: liquidez, MSS, gestión del riesgo…"
            aria-label="Buscar en Knowledge"
            className="pl-9"
            data-testid="knowledge-search"
          />
        </div>
        {suggestions.length ? (
          <div
            className="flex flex-wrap items-center gap-1.5 text-[12px]"
            data-testid="concept-suggestions"
          >
            <span className="text-muted">Conceptos:</span>
            {suggestions.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setConceptSlug(c.slug);
                  setText("");
                }}
                className="rounded-full border border-accent/30 bg-accent/8 px-2.5 py-0.5 text-fg/90 hover:bg-accent/15"
              >
                {c.name}
              </button>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={kind}
            onChange={setKind}
            size="sm"
            options={[
              { value: "all", label: "Todo" },
              { value: "guide", label: "Guías" },
              { value: "resource", label: "Recursos" },
              { value: "question", label: "Preguntas" },
            ]}
          />
          <Select
            value={sort}
            onChange={(e) => setSort(e.target.value as KnowledgeFilter["sort"])}
            aria-label="Ordenar"
            className="h-8 w-auto text-[12.5px]"
            data-testid="knowledge-sort"
          >
            <option value="recent">Más recientes</option>
            <option value="helpful">Más útiles</option>
          </Select>
          <Button
            size="sm"
            variant={saved ? "outline" : "ghost"}
            aria-pressed={saved}
            onClick={() => setSaved((v) => !v)}
            data-testid="knowledge-saved"
          >
            <Bookmark className={saved ? "fill-current" : undefined} />{" "}
            Guardados
          </Button>
          {concept ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/12 py-0.5 pr-1 pl-2.5 text-[12px]"
              data-testid="concept-filter-chip"
            >
              {concept.name}
              <button
                type="button"
                className="grid size-5 place-items-center rounded-full hover:bg-white/10"
                aria-label={`Quitar el filtro ${concept.name}`}
                onClick={() => setConceptSlug(null)}
              >
                <X className="size-3" />
              </button>
            </span>
          ) : null}
        </div>
        <div
          className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
          role="group"
          aria-label="Temas"
        >
          {[
            { slug: null, label: "Todos los temas" } as const,
            ...SOCIAL_TOPICS,
          ].map((t) => (
            <button
              key={t.slug ?? "all"}
              type="button"
              aria-pressed={topic === t.slug}
              onClick={() => setTopic(t.slug)}
              className={cn(
                "h-8 shrink-0 rounded-full border px-3 text-[12px] font-medium transition",
                topic === t.slug
                  ? "border-accent/50 bg-accent/12 text-fg"
                  : "border-white/8 text-muted hover:bg-white/[0.05] hover:text-fg",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        {list.isPending && list.fetchStatus !== "idle" ? (
          <EntryListSkeleton />
        ) : list.isError ? (
          <ErrorState
            message={socialErrorMessage(list.error)}
            onRetry={() => void list.refetch()}
          />
        ) : !items.length ? (
          <div className="glass">
            <EmptyState
              icon={filtered ? <SearchX /> : <Network />}
              title={
                saved
                  ? "No has guardado nada en Knowledge"
                  : filtered
                    ? "Nada coincide con tu búsqueda"
                    : "Knowledge está esperando su primera aportación"
              }
              description={
                saved
                  ? "Guarda guías y recursos para repasarlos más tarde. Solo tú ves esta lista."
                  : filtered
                    ? "Prueba con otro concepto, quita filtros o pregunta a la comunidad."
                    : "Comparte una guía, un recurso útil o una pregunta."
              }
              action={
                !saved ? (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => setCreating(true)}
                  >
                    <Plus /> {filtered ? "Hacer una pregunta" : "Aportar"}
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <>
            <ul className="space-y-3" data-testid="knowledge-list">
              {items.map((e) => (
                <EntryCard key={e.id} e={e} graph={graph.data} now={now} />
              ))}
            </ul>
            {list.hasNextPage ? (
              <div className="flex justify-center">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={list.isFetchingNextPage}
                  onClick={() => void list.fetchNextPage()}
                >
                  {list.isFetchingNextPage ? (
                    <Loader2 className="animate-spin" />
                  ) : null}
                  Cargar más
                </Button>
              </div>
            ) : null}
          </>
        )}
      </section>

      <KnowledgeFormDialog
        open={creating}
        onOpenChange={setCreating}
        initialKind={filtered && !items.length ? "question" : "guide"}
        initialConcept={concept?.id}
      />
    </div>
  );
}
