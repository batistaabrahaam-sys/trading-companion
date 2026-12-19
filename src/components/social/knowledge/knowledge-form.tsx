"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  type ConceptGraph,
  type KnowledgeEntry,
  type KnowledgeKind,
  MAX_CONCEPTS,
  matchConcepts,
  useConceptGraph,
  useKnowledgeActions,
} from "@/lib/social/knowledge";
import { TopicPicker } from "../feed/topic-picker";
import { conceptFamily, FAMILY_DOT } from "./knowledge-bits";
import { cn } from "@/lib/utils";

const PLACEHOLDER: Record<KnowledgeKind, { title: string; body: string }> = {
  guide: {
    title: "Ej.: Cómo marco un MSS en 5 minutos",
    body: "Explica el concepto paso a paso, con tus palabras. Evita prometer resultados.",
  },
  resource: {
    title: "Ej.: Plantilla de diario de trading",
    body: "Qué es el recurso y por qué te resulta útil.",
  },
  question: {
    title: "Ej.: ¿Cuándo un BOS deja de ser válido?",
    body: "Da contexto: temporalidad, qué ves y qué dudas tienes.",
  },
};

/** Searchable concept list: pick up to 6 concepts of the knowledge graph. */
function ConceptPicker({
  graph,
  value,
  onChange,
}: {
  graph: ConceptGraph | undefined;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [text, setText] = useState("");
  if (!graph) return <div className="skeleton h-10 rounded-xl" />;
  const found = text.trim()
    ? matchConcepts(graph, text)
    : graph.concepts.filter((c) => c.level === 1 || c.entries_count > 0);
  const full = value.length >= MAX_CONCEPTS;
  return (
    <div className="space-y-2">
      {value.length ? (
        <div className="flex flex-wrap gap-1.5" data-testid="picked-concepts">
          {value.map((id) => {
            const c = graph.byId.get(id);
            if (!c) return null;
            return (
              <span
                key={id}
                className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent/12 py-0.5 pr-1 pl-2 text-[11.5px]"
              >
                {c.name}
                <button
                  type="button"
                  className="grid size-4 place-items-center rounded-full hover:bg-white/10"
                  aria-label={`Quitar ${c.name}`}
                  onClick={() => onChange(value.filter((x) => x !== id))}
                >
                  <X className="size-3" />
                </button>
              </span>
            );
          })}
        </div>
      ) : null}
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Buscar concepto: liquidez, FVG, drawdown…"
          aria-label="Buscar concepto"
          className="pl-9"
          data-testid="concept-search"
        />
      </div>
      <div
        className="scrollbar-thin flex max-h-28 flex-wrap gap-1.5 overflow-y-auto"
        role="group"
        aria-label="Conceptos"
      >
        {found.length ? (
          found.map((c) => {
            const on = value.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                onClick={() =>
                  onChange(
                    on ? value.filter((x) => x !== c.id) : [...value, c.id],
                  )
                }
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] transition disabled:opacity-40",
                  on
                    ? "border-accent/40 bg-accent/15 text-fg"
                    : "border-white/10 text-muted hover:text-fg",
                )}
                data-testid={`concept-option-${c.slug}`}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    FAMILY_DOT[conceptFamily(c.topic)],
                  )}
                  aria-hidden
                />
                {c.name}
              </button>
            );
          })
        ) : (
          <p className="text-[12px] text-muted">Ningún concepto coincide.</p>
        )}
      </div>
    </div>
  );
}

function KnowledgeForm({
  entry,
  initialKind,
  initialConcept,
  onDone,
}: {
  entry?: KnowledgeEntry;
  initialKind: KnowledgeKind;
  initialConcept?: string;
  onDone: (id: string) => void;
}) {
  const { me } = useSocial();
  const graph = useConceptGraph();
  const { create, update } = useKnowledgeActions();
  const [kind, setKind] = useState<KnowledgeKind>(entry?.kind ?? initialKind);
  const [title, setTitle] = useState(entry?.title ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [url, setUrl] = useState(entry?.url ?? "");
  const [topics, setTopics] = useState<string[]>(entry?.topics ?? []);
  const [concepts, setConcepts] = useState<string[]>(
    entry?.concept_ids ?? (initialConcept ? [initialConcept] : []),
  );
  const busy = create.isPending || update.isPending;

  const urlOk = !url.trim() || /^https:\/\/\S+$/.test(url.trim());
  const titleOk = title.trim().length >= 5;
  const needsUrl = kind === "resource" && !url.trim();
  const canSubmit = titleOk && urlOk && !needsUrl && !busy;

  function submit() {
    if (!canSubmit) return;
    const input = { kind, title, body, url, topics, concepts };
    if (entry)
      update.mutate(
        { entry, input },
        {
          onSuccess: () => {
            toast.success("Cambios guardados");
            onDone(entry.id);
          },
          onError: (e) => toast.error(socialErrorMessage(e)),
        },
      );
    else
      create.mutate(input, {
        onSuccess: (id) => {
          toast.success(
            kind === "question"
              ? "Pregunta publicada"
              : "Publicado en Knowledge",
          );
          onDone(id);
        },
        onError: (e) => toast.error(socialErrorMessage(e)),
      });
  }

  return (
    <form
      className="space-y-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      data-testid="knowledge-form"
    >
      {!entry ? (
        <Segmented
          value={kind}
          onChange={setKind}
          className="w-full"
          options={[
            { value: "guide", label: "Guía" },
            { value: "resource", label: "Recurso" },
            { value: "question", label: "Pregunta" },
          ]}
        />
      ) : null}
      <Field label="Título">
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={140}
          placeholder={PLACEHOLDER[kind].title}
          required
          data-testid="knowledge-title"
        />
      </Field>
      <Field label={kind === "question" ? "Detalles" : "Contenido"}>
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={20000}
          rows={kind === "guide" ? 7 : 4}
          placeholder={PLACEHOLDER[kind].body}
          data-testid="knowledge-body"
        />
      </Field>
      {kind !== "question" || url ? (
        <Field
          label={kind === "resource" ? "Enlace" : "Enlace (opcional)"}
          hint={
            me.new_account
              ? "Las cuentas nuevas pueden compartir enlaces pasadas 24 horas."
              : "Solo enlaces https://"
          }
        >
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            maxLength={500}
            inputMode="url"
            placeholder="https://"
            aria-invalid={!urlOk}
            data-testid="knowledge-url"
          />
        </Field>
      ) : null}
      <Field
        label="Conceptos"
        hint={`Hasta ${MAX_CONCEPTS}. Conectan tu aportación con el mapa.`}
      >
        <ConceptPicker
          graph={graph.data}
          value={concepts}
          onChange={setConcepts}
        />
      </Field>
      <Field label="Temas">
        <TopicPicker value={topics} onChange={setTopics} />
      </Field>
      <p className="text-[11.5px] text-muted">
        Comparte conocimiento, no promesas: sin señales de pago, sin resultados
        garantizados y sin datos de cuentas.
      </p>
      <div className="flex justify-end gap-2 pt-1">
        <Button
          type="submit"
          variant="primary"
          disabled={!canSubmit}
          data-testid="knowledge-submit"
        >
          {busy ? <Loader2 className="animate-spin" /> : null}
          {entry ? "Guardar" : "Publicar"}
        </Button>
      </div>
    </form>
  );
}

export function KnowledgeFormDialog({
  open,
  onOpenChange,
  entry,
  initialKind = "guide",
  initialConcept,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  entry?: KnowledgeEntry;
  initialKind?: KnowledgeKind;
  initialConcept?: string;
}) {
  const router = useRouter();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={entry ? "Editar aportación" : "Nueva aportación"}
        description={
          entry
            ? undefined
            : "Una guía, un recurso o una pregunta para aprender juntos."
        }
        className="max-w-xl"
      >
        {open ? (
          <KnowledgeForm
            entry={entry}
            initialKind={initialKind}
            initialConcept={initialConcept}
            onDone={(id) => {
              onOpenChange(false);
              if (!entry) router.push(`/app/social/knowledge/${id}`);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
