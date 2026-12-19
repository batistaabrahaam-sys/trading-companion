"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  EyeOff,
  Flag,
  FolderPlus,
  Link2,
  Loader2,
  Network,
  PenLine,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { profileHref, timeAgo } from "@/lib/social/format";
import {
  type Answer,
  type KnowledgeEntry,
  useAnswerActions,
  useAnswers,
  useConceptGraph,
  useKnowledgeActions,
  useKnowledgeEntry,
  useRelatedKnowledge,
} from "@/lib/social/knowledge";
import { topicLabel } from "@/lib/social/topics";
import type { ReportTarget } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { CollectionPicker } from "../feed/collection-picker";
import { ReportDialog } from "../report-dialog";
import { RichText, hostOf } from "../rich-text";
import { SafetyNote } from "../safety-note";
import { ConceptChip, KindBadge } from "./knowledge-bits";
import { KnowledgeFormDialog } from "./knowledge-form";

function copyLink(path: string) {
  void navigator.clipboard
    ?.writeText(`${window.location.origin}${path}`)
    .then(() => toast.success("Enlace copiado"))
    .catch(() => toast.error("No se pudo copiar el enlace"));
}

function HelpfulVote({ e, own }: { e: KnowledgeEntry; own: boolean }) {
  const { vote } = useKnowledgeActions();
  const set = (helpful: boolean) =>
    vote.mutate(
      { entry: e, helpful: e.my_vote === helpful ? null : helpful },
      { onError: (err) => toast.error(socialErrorMessage(err)) },
    );
  return (
    <div
      className="flex flex-wrap items-center gap-2"
      data-testid="helpful-vote"
    >
      {!own ? (
        <>
          <span className="text-[12.5px] text-muted">
            ¿Te ha resultado útil?
          </span>
          <Button
            size="sm"
            variant={e.my_vote === true ? "outline" : "ghost"}
            aria-pressed={e.my_vote === true}
            disabled={vote.isPending}
            onClick={() => set(true)}
            data-testid="vote-helpful"
          >
            <ThumbsUp
              className={e.my_vote === true ? "fill-current" : undefined}
            />{" "}
            Sí
          </Button>
          <Button
            size="sm"
            variant={e.my_vote === false ? "outline" : "ghost"}
            aria-pressed={e.my_vote === false}
            disabled={vote.isPending}
            onClick={() => set(false)}
            data-testid="vote-not-helpful"
          >
            <ThumbsDown
              className={e.my_vote === false ? "fill-current" : undefined}
            />{" "}
            No
          </Button>
        </>
      ) : null}
      <span className="text-[12px] text-muted" data-testid="helpful-count">
        {e.votes_count
          ? `${e.helpful_count} de ${e.votes_count} ${e.votes_count === 1 ? "persona lo encontró útil" : "personas lo encontraron útil"}`
          : own
            ? "Aún sin votos"
            : "Sé la primera persona en valorarlo"}
      </span>
    </div>
  );
}

function AnswerItem({
  a,
  entry,
  canAccept,
  now,
}: {
  a: Answer;
  entry: KnowledgeEntry;
  canAccept: boolean;
  now: number;
}) {
  const { userId } = useSocial();
  const actions = useAnswerActions(entry.id);
  const own = a.author_id === userId;
  const accepted = entry.accepted_answer_id === a.id;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(a.body);
  const [report, setReport] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));

  return (
    <li
      id={`answer-${a.id}`}
      className={cn(
        "space-y-2 rounded-2xl border p-3.5",
        accepted
          ? "border-emerald/35 bg-emerald/[0.06]"
          : "border-white/8 bg-white/[0.02]",
      )}
      data-testid="answer"
      data-accepted={accepted || undefined}
    >
      <div className="flex items-center gap-2">
        {a.author ? (
          <Link
            href={profileHref(a.author.username)}
            className="flex min-w-0 items-center gap-2"
          >
            <Avatar profile={a.author} size={26} />
            <span className="truncate text-[13px] font-medium">
              {a.author.display_name}
            </span>
          </Link>
        ) : null}
        <span className="text-[11.5px] text-muted">
          · {timeAgo(a.created_at, now)}
        </span>
        {accepted ? (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald">
            <CheckCircle2 className="size-3.5" /> Respuesta aceptada
          </span>
        ) : null}
        <Menu
          className="ml-auto"
          testId="answer-menu"
          items={[
            {
              label: accepted ? "Quitar como aceptada" : "Marcar como aceptada",
              icon: <CheckCircle2 />,
              hidden: !canAccept,
              testId: "answer-accept",
              onSelect: () =>
                actions.accept.mutate(accepted ? null : a.id, {
                  onSuccess: () =>
                    toast.success(
                      accepted ? "Ya no está marcada" : "Respuesta aceptada",
                    ),
                  onError: fail,
                }),
            },
            {
              label: "Editar",
              icon: <PenLine />,
              hidden: !own,
              onSelect: () => setEditing(true),
            },
            {
              label: "Eliminar",
              icon: <Trash2 />,
              danger: true,
              hidden: !own,
              onSelect: () => setConfirm(true),
            },
            {
              label: "Denunciar",
              icon: <Flag />,
              hidden: own,
              onSelect: () => setReport(true),
            },
          ]}
        />
      </div>
      {a.hidden ? (
        <p className="flex items-center gap-1.5 text-[11.5px] text-orange">
          <EyeOff className="size-3.5" /> Oculta tras varias denuncias. Solo tú
          y el equipo de moderación la veis.
        </p>
      ) : null}
      <SafetyNote flags={a.flags} />
      {editing ? (
        <div className="space-y-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            maxLength={5000}
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={text.trim().length < 2 || actions.edit.isPending}
              onClick={() =>
                actions.edit.mutate(
                  { id: a.id, body: text },
                  { onSuccess: () => setEditing(false), onError: fail },
                )
              }
            >
              Guardar
            </Button>
          </div>
        </div>
      ) : (
        <RichText
          text={a.body}
          className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words text-fg/90"
        />
      )}
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={a.voted_by_me ? "outline" : "ghost"}
          aria-pressed={a.voted_by_me}
          disabled={own || actions.vote.isPending}
          onClick={() => actions.vote.mutate(a, { onError: fail })}
          data-testid="answer-vote"
        >
          <ThumbsUp className={a.voted_by_me ? "fill-current" : undefined} />{" "}
          Útil
          {a.helpful_count ? ` · ${a.helpful_count}` : ""}
        </Button>
      </div>
      <ReportDialog
        open={report}
        onOpenChange={setReport}
        target="answer"
        id={a.id}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="¿Eliminar tu respuesta?"
        confirmLabel="Eliminar"
        danger
        onConfirm={() => actions.remove.mutate(a.id, { onError: fail })}
      />
    </li>
  );
}

function Answers({ entry, now }: { entry: KnowledgeEntry; now: number }) {
  const { userId } = useSocial();
  const answers = useAnswers(entry.id);
  const { post } = useAnswerActions(entry.id);
  const [text, setText] = useState("");
  const canAccept = entry.author_id === userId;
  const list = [...(answers.data ?? [])].sort(
    (a, b) =>
      Number(b.id === entry.accepted_answer_id) -
        Number(a.id === entry.accepted_answer_id) ||
      b.helpful_count - a.helpful_count ||
      a.created_at.localeCompare(b.created_at),
  );
  return (
    <section
      className="glass space-y-3 !rounded-3xl p-4 sm:p-5"
      data-testid="answers"
    >
      <h2 className="text-[14px] font-semibold">
        {entry.answers_count}{" "}
        {entry.answers_count === 1 ? "respuesta" : "respuestas"}
      </h2>
      {answers.isPending ? (
        <Skeleton className="h-20 rounded-2xl" />
      ) : answers.isError ? (
        <ErrorState
          message={socialErrorMessage(answers.error)}
          onRetry={() => void answers.refetch()}
        />
      ) : list.length ? (
        <ul className="space-y-2.5">
          {list.map((a) => (
            <AnswerItem
              key={a.id}
              a={a}
              entry={entry}
              canAccept={canAccept}
              now={now}
            />
          ))}
        </ul>
      ) : (
        <p className="text-[12.5px] text-muted">
          Todavía no hay respuestas. Si sabes algo, compártelo: explicar también
          ayuda a aprender.
        </p>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim().length < 2) return;
          post.mutate(text, {
            onSuccess: () => {
              setText("");
              toast.success("Respuesta publicada");
            },
            onError: (err) => toast.error(socialErrorMessage(err)),
          });
        }}
      >
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder="Escribe tu respuesta. Explica el porqué, no solo el qué."
          aria-label="Tu respuesta"
          data-testid="answer-input"
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            variant="primary"
            disabled={text.trim().length < 2 || post.isPending}
            data-testid="answer-submit"
          >
            {post.isPending ? <Loader2 className="animate-spin" /> : null}{" "}
            Responder
          </Button>
        </div>
      </form>
    </section>
  );
}

function Related({ id }: { id: string }) {
  const related = useRelatedKnowledge(id);
  if (related.isPending) return <Skeleton className="h-24 rounded-3xl" />;
  if (related.isError || !related.data?.length) return null;
  return (
    <section
      className="glass space-y-2 !rounded-3xl p-4 sm:p-5"
      data-testid="related"
    >
      <h2 className="flex items-center gap-2 text-[14px] font-semibold">
        <Network className="size-4 text-accent" /> Relacionado
      </h2>
      <ul className="divide-y divide-white/6">
        {related.data.map((r) => (
          <li key={r.id} className="py-2">
            <Link
              href={`/app/social/knowledge/${r.id}`}
              className="flex items-center gap-2 text-[13px] hover:text-accent"
            >
              <KindBadge kind={r.kind} />
              <span className="line-clamp-1 flex-1">{r.title}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] text-muted">
                <ThumbsUp className="size-3" /> {r.helpful_count}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function EntryView({ id }: { id: string }) {
  const { userId } = useSocial();
  const router = useRouter();
  const q = useKnowledgeEntry(id);
  const graph = useConceptGraph();
  const { save, remove } = useKnowledgeActions();
  const [now] = useState(Date.now);
  const [editing, setEditing] = useState(false);
  const [collect, setCollect] = useState(false);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [confirm, setConfirm] = useState(false);

  if (q.isPending)
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-56 rounded-3xl" />
      </div>
    );
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  const e = q.data;
  if (!e)
    return (
      <div className="glass">
        <EmptyState
          icon={<Network />}
          title="Esta aportación no está disponible"
          description="Puede que se haya eliminado o que su autor tenga el perfil privado."
          action={
            <Button size="sm" variant="ghost" asChild>
              <Link href="/app/social/knowledge">Ir a Knowledge</Link>
            </Button>
          }
        />
      </div>
    );
  const own = e.author_id === userId;
  const concepts = e.concept_ids
    .map((c) => graph.data?.byId.get(c))
    .filter(Boolean) as NonNullable<typeof graph.data>["concepts"];
  const path = `/app/social/knowledge/${e.id}`;
  const fail = (err: unknown) => toast.error(socialErrorMessage(err));

  return (
    <div className="space-y-4" data-testid="knowledge-entry">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/app/social/knowledge">
          <ArrowLeft /> Knowledge
        </Link>
      </Button>
      <article className="glass space-y-3.5 !rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <KindBadge kind={e.kind} />
          {e.author ? (
            <Link
              href={profileHref(e.author.username)}
              className="flex min-w-0 items-center gap-2 text-[12.5px] text-muted hover:text-fg"
            >
              <Avatar profile={e.author} size={22} />
              <span className="truncate">{e.author.display_name}</span>
            </Link>
          ) : null}
          <span className="text-[12px] text-muted">
            · {timeAgo(e.created_at, now)}
            {e.updated_at > e.created_at ? " · editado" : ""}
          </span>
          <Menu
            className="ml-auto"
            testId="entry-menu"
            items={[
              {
                label: "Copiar enlace",
                icon: <Link2 />,
                onSelect: () => copyLink(path),
              },
              {
                label: "Añadir a una colección",
                icon: <FolderPlus />,
                onSelect: () => setCollect(true),
              },
              {
                label: "Editar",
                icon: <PenLine />,
                hidden: !own,
                onSelect: () => setEditing(true),
                testId: "entry-edit",
              },
              {
                label: "Eliminar",
                icon: <Trash2 />,
                danger: true,
                hidden: !own,
                onSelect: () => setConfirm(true),
                testId: "entry-delete",
              },
              {
                label: "Denunciar",
                icon: <Flag />,
                hidden: own,
                onSelect: () => setReport("knowledge"),
              },
            ]}
          />
        </div>
        <h1
          className="font-display text-xl leading-snug font-semibold tracking-tight"
          data-testid="entry-title"
        >
          {e.title}
        </h1>
        {e.hidden ? (
          <p className="flex items-center gap-1.5 rounded-xl bg-orange/10 px-3 py-2 text-[12px] text-orange">
            <EyeOff className="size-4" /> Oculta tras varias denuncias. Solo tú
            y el equipo de moderación la veis.
          </p>
        ) : null}
        <SafetyNote flags={e.flags} />
        {e.body ? <RichText text={e.body} /> : null}
        {e.url ? (
          <a
            href={e.url}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="glass-inset flex items-center gap-3 rounded-2xl p-3 hover:bg-white/[0.04]"
            data-testid="entry-url"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-cyan/12 text-cyan">
              <ExternalLink className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium">
                {hostOf(e.url)}
              </span>
              <span className="block truncate text-[11.5px] text-muted">
                {e.url}
              </span>
            </span>
          </a>
        ) : null}
        {concepts.length || e.topics.length ? (
          <div className="flex flex-wrap gap-1.5">
            {concepts.map((c) => (
              <ConceptChip key={c.id} concept={c} />
            ))}
            {e.topics.map((t) => (
              <span key={t} className="px-1 py-0.5 text-[11.5px] text-muted">
                #{topicLabel(t)}
              </span>
            ))}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 pt-3">
          <HelpfulVote e={e} own={own} />
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={e.saved_by_me}
              disabled={save.isPending}
              onClick={() =>
                save.mutate(e, {
                  onSuccess: () =>
                    toast.success(
                      e.saved_by_me ? "Quitado de guardados" : "Guardado",
                    ),
                  onError: fail,
                })
              }
              data-testid="entry-save"
            >
              <Bookmark
                className={
                  e.saved_by_me ? "fill-current text-accent" : undefined
                }
              />
              {e.saved_by_me ? "Guardado" : "Guardar"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setCollect(true)}
              data-testid="entry-collect"
            >
              <FolderPlus /> Colección
            </Button>
          </div>
        </div>
      </article>

      {e.kind === "question" ? <Answers entry={e} now={now} /> : null}
      <Related id={e.id} />

      {own ? (
        <KnowledgeFormDialog
          open={editing}
          onOpenChange={setEditing}
          entry={e}
        />
      ) : null}
      {collect ? (
        <CollectionPicker
          itemType="knowledge"
          itemId={e.id}
          onClose={() => setCollect(false)}
        />
      ) : null}
      <ReportDialog
        open={report !== null}
        onOpenChange={(v) => !v && setReport(null)}
        target="knowledge"
        id={e.id}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="¿Eliminar esta aportación?"
        description={
          e.kind === "question"
            ? "También se borran sus respuestas."
            : undefined
        }
        confirmLabel="Eliminar"
        danger
        onConfirm={() =>
          remove.mutate(e.id, {
            onSuccess: () => {
              toast.success("Eliminada");
              router.replace("/app/social/knowledge");
            },
            onError: fail,
          })
        }
      />
    </div>
  );
}
