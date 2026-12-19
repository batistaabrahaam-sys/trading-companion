"use client";

import Link from "next/link";
import {
  BookOpenText,
  CheckCircle2,
  CircleHelp,
  Link2,
  MessageSquare,
  ThumbsUp,
} from "lucide-react";
import { compact, timeAgo } from "@/lib/social/format";
import {
  type ConceptGraph,
  type KnowledgeEntry,
  type KnowledgeKind,
  KIND_LABEL,
} from "@/lib/social/knowledge";
import { topicLabel } from "@/lib/social/topics";
import { cn } from "@/lib/utils";
import { hostOf } from "../rich-text";

const KIND_ICON: Record<KnowledgeKind, typeof BookOpenText> = {
  guide: BookOpenText,
  resource: Link2,
  question: CircleHelp,
};

/** Topic families of the concept map: price structure, risk and routine, psychology. */
export function conceptFamily(topic: string): "structure" | "plan" | "mind" {
  if (topic === "psicologia") return "mind";
  if (
    ["risk-management", "disciplina", "journaling", "backtesting"].includes(
      topic,
    )
  )
    return "plan";
  return "structure";
}
export const FAMILY_LABEL = {
  structure: "Estructura y precio",
  plan: "Riesgo, plan y rutina",
  mind: "Psicología",
} as const;
export const FAMILY_DOT = {
  structure: "bg-accent",
  plan: "bg-emerald",
  mind: "bg-violet",
} as const;

export function KindBadge({ kind }: { kind: KnowledgeKind }) {
  const Icon = KIND_ICON[kind];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
        kind === "question"
          ? "border-orange/30 bg-orange/10 text-orange"
          : kind === "resource"
            ? "border-cyan/30 bg-cyan/10 text-cyan"
            : "border-accent/30 bg-accent/10 text-accent",
      )}
    >
      <Icon className="size-3" /> {KIND_LABEL[kind]}
    </span>
  );
}

export function ConceptChip({
  concept,
  className,
}: {
  concept: { slug: string; name: string; topic: string };
  className?: string;
}) {
  return (
    <Link
      href={`/app/social/knowledge/c/${concept.slug}`}
      className={cn(
        "relative z-10 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[11px] text-fg/85 transition hover:border-accent/40 hover:text-fg",
        className,
      )}
      data-testid="concept-chip"
    >
      <span
        className={cn(
          "size-1.5 rounded-full",
          FAMILY_DOT[conceptFamily(concept.topic)],
        )}
        aria-hidden
      />
      {concept.name}
    </Link>
  );
}

/** A guide, resource or question in a list. The whole card opens it. */
export function EntryCard({
  e,
  graph,
  now,
}: {
  e: KnowledgeEntry;
  graph: ConceptGraph | undefined;
  now: number;
}) {
  const concepts = e.concept_ids
    .map((id) => graph?.byId.get(id))
    .filter(Boolean) as ConceptGraph["concepts"];
  return (
    <li
      className="glass glass-lift relative space-y-2 !rounded-2xl p-4"
      data-testid="knowledge-card"
    >
      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
        <KindBadge kind={e.kind} />
        {e.author ? (
          <span className="truncate">{e.author.display_name}</span>
        ) : null}
        <span aria-hidden>·</span>
        <time dateTime={e.created_at}>{timeAgo(e.created_at, now)}</time>
      </div>
      <Link
        href={`/app/social/knowledge/${e.id}`}
        className="block text-[15px] leading-snug font-semibold after:absolute after:inset-0 after:content-['']"
      >
        {e.title}
      </Link>
      {e.body ? (
        <p className="line-clamp-2 text-[13px] text-fg/75">{e.body}</p>
      ) : null}
      {e.url ? (
        <p className="flex items-center gap-1 text-[12px] text-cyan">
          <Link2 className="size-3.5" /> {hostOf(e.url)}
        </p>
      ) : null}
      {concepts.length || e.topics.length ? (
        <div className="flex flex-wrap gap-1.5">
          {concepts.map((c) => (
            <ConceptChip key={c.id} concept={c} />
          ))}
          {e.topics.map((t) => (
            <span
              key={t}
              className="rounded-full px-1.5 py-0.5 text-[11px] text-muted"
            >
              #{topicLabel(t)}
            </span>
          ))}
        </div>
      ) : null}
      <div className="flex items-center gap-4 pt-0.5 text-[12px] text-muted">
        <span
          className="inline-flex items-center gap-1"
          title="Votos de «útil»"
        >
          <ThumbsUp className="size-3.5" /> {compact(e.helpful_count)}
        </span>
        {e.kind === "question" ? (
          <span className="inline-flex items-center gap-1">
            {e.accepted_answer_id ? (
              <CheckCircle2 className="size-3.5 text-emerald" />
            ) : (
              <MessageSquare className="size-3.5" />
            )}
            {e.answers_count}{" "}
            {e.answers_count === 1 ? "respuesta" : "respuestas"}
          </span>
        ) : null}
      </div>
    </li>
  );
}

export function EntryListSkeleton() {
  return (
    <ul className="space-y-3" aria-busy="true" aria-label="Cargando">
      {[0, 1, 2].map((i) => (
        <li key={i} className="glass space-y-2 !rounded-2xl p-4">
          <div className="skeleton h-3 w-32 rounded" />
          <div className="skeleton h-4 w-3/4 rounded" />
          <div className="skeleton h-3 w-full rounded" />
        </li>
      ))}
    </ul>
  );
}
