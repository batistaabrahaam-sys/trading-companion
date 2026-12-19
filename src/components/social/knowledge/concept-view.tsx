"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CircleHelp, Loader2, Network, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  type Concept,
  LEVEL_LABEL,
  neighbours,
  useConceptGraph,
  useKnowledgeSearch,
} from "@/lib/social/knowledge";
import { topicLabel } from "@/lib/social/topics";
import { cn } from "@/lib/utils";
import {
  ConceptChip,
  conceptFamily,
  EntryCard,
  EntryListSkeleton,
  FAMILY_DOT,
  FAMILY_LABEL,
} from "./knowledge-bits";
import { KnowledgeFormDialog } from "./knowledge-form";

function Group({ title, items }: { title: string; items: Concept[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="mb-1.5 text-[11.5px] font-semibold tracking-wide text-muted uppercase">
        {title}
      </h3>
      <div className="flex flex-wrap gap-1.5">
        {items.map((c) => (
          <ConceptChip key={c.id} concept={c} className="text-[12px]" />
        ))}
      </div>
    </div>
  );
}

function Entries({ concept }: { concept: Concept }) {
  const graph = useConceptGraph();
  const [now] = useState(Date.now);
  const list = useKnowledgeSearch({
    q: "",
    kind: null,
    concept: concept.id,
    topic: null,
    sort: "helpful",
    saved: false,
  });
  const items = list.data?.pages.flat() ?? [];
  if (list.isPending) return <EntryListSkeleton />;
  if (list.isError)
    return (
      <ErrorState
        message={socialErrorMessage(list.error)}
        onRetry={() => void list.refetch()}
      />
    );
  if (!items.length) return null;
  return (
    <>
      <ul className="space-y-3" data-testid="concept-entries">
        {items.map((e) => (
          <EntryCard key={e.id} e={e} graph={graph.data} now={now} />
        ))}
      </ul>
      {list.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            size="sm"
            variant="ghost"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? (
              <Loader2 className="animate-spin" />
            ) : null}{" "}
            Cargar más
          </Button>
        </div>
      ) : null}
    </>
  );
}

export function ConceptView({ slug }: { slug: string }) {
  const graph = useConceptGraph();
  const [compose, setCompose] = useState<"guide" | "question" | null>(null);
  if (graph.isPending)
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-48 rounded-3xl" />
      </div>
    );
  if (graph.isError)
    return (
      <ErrorState
        message={socialErrorMessage(graph.error)}
        onRetry={() => void graph.refetch()}
      />
    );
  const c = graph.data.bySlug.get(slug);
  if (!c)
    return (
      <div className="glass">
        <EmptyState
          icon={<Network />}
          title="Este concepto no existe"
          action={
            <Button size="sm" variant="ghost" asChild>
              <Link href="/app/social/knowledge">Ir a Knowledge</Link>
            </Button>
          }
        />
      </div>
    );
  const n = neighbours(graph.data, c.id);
  const fam = conceptFamily(c.topic);

  return (
    <div className="space-y-4" data-testid="concept-view">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/app/social/knowledge">
          <ArrowLeft /> Knowledge
        </Link>
      </Button>
      <section className="glass space-y-4 !rounded-3xl p-4 sm:p-5">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={cn("size-2 rounded-full", FAMILY_DOT[fam])}
                aria-hidden
              />
              {FAMILY_LABEL[fam]}
            </span>
            <span aria-hidden>·</span> {LEVEL_LABEL[c.level]}
            <span aria-hidden>·</span> {topicLabel(c.topic)}
          </p>
          <h1
            className="mt-1 font-display text-xl font-semibold tracking-tight"
            data-testid="concept-name"
          >
            {c.name}
          </h1>
          {c.aliases.length ? (
            <p className="mt-0.5 text-[12px] text-muted">
              También: {c.aliases.join(", ")}
            </p>
          ) : null}
          <p className="mt-2 text-[14px] leading-relaxed text-fg/90">
            {c.summary}
          </p>
        </div>
        <div
          className="grid gap-3 sm:grid-cols-2"
          data-testid="concept-neighbours"
        >
          <Group title="Antes conviene saber" items={n.before} />
          <Group title="Después puedes estudiar" items={n.after} />
          <Group title="Forma parte de" items={n.partOf} />
          <Group title="Se compone de" items={n.parts} />
          <Group title="Relacionado" items={n.related} />
        </div>
        <div className="flex flex-wrap gap-2 border-t border-white/6 pt-3">
          <Button
            size="sm"
            variant="primary"
            onClick={() => setCompose("guide")}
            data-testid="concept-write"
          >
            <Plus /> Escribir sobre{" "}
            {c.name.length > 22 ? "este concepto" : c.name}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setCompose("question")}
          >
            <CircleHelp /> Preguntar
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-[14px] font-semibold">
          Aportaciones sobre {c.name}{" "}
          <span className="font-normal text-muted">({c.entries_count})</span>
        </h2>
        {c.entries_count ? (
          <Entries concept={c} />
        ) : (
          <div className="glass">
            <EmptyState
              compact
              icon={<Network />}
              title="Todavía nadie ha escrito sobre este concepto"
              description="Explícalo con tus palabras o pregunta lo que no tengas claro."
            />
          </div>
        )}
      </section>

      <KnowledgeFormDialog
        open={compose !== null}
        onOpenChange={(v) => !v && setCompose(null)}
        initialKind={compose ?? "guide"}
        initialConcept={c.id}
      />
    </div>
  );
}
