"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import {
  BarChart3,
  Bookmark,
  BookmarkPlus,
  EyeOff,
  ExternalLink,
  Flag,
  Globe2,
  Heart,
  HelpCircle,
  Library,
  Link2,
  MessageCircle,
  Pencil,
  Quote,
  Repeat2,
  Share2,
  Trash2,
  Ban,
  Users,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Menu } from "@/components/ui/menu";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { compact, timeAgo } from "@/lib/social/format";
import { useBlock, useMute } from "@/lib/social/people";
import {
  type Post,
  isPlainRepost,
  postKeys,
  postUrl,
  useDeletePost,
  useLike,
  useRepost,
  useSave,
  useVote,
} from "@/lib/social/posts";
import { topicLabel } from "@/lib/social/topics";
import { Avatar, NameLine } from "../avatar";
import { RichText, hostOf } from "../rich-text";
import { SafetyNote } from "../safety-note";
import { MediaGrid } from "../media-view";
import { ReportDialog } from "../report-dialog";
import { topicHref } from "../trends";
import { CollectionPicker } from "./collection-picker";
import { EditPostDialog } from "./edit-post";
import { QuoteDialog } from "./quote-dialog";
import { cn } from "@/lib/utils";

const KIND: Record<string, { label: string; icon: React.ReactNode }> = {
  question: { label: "Pregunta", icon: <HelpCircle className="size-3.5" /> },
  poll: { label: "Encuesta", icon: <BarChart3 className="size-3.5" /> },
  resource: {
    label: "Recurso educativo",
    icon: <Library className="size-3.5" />,
  },
};

export async function sharePost(id: string) {
  const url = postUrl(id);
  try {
    if (navigator.share) {
      await navigator.share({ url, title: "Publicación en Social Hub" });
      return;
    }
  } catch {
    return;
  }
  await navigator.clipboard?.writeText(url);
  toast.success("Enlace copiado");
}

/** A post in a feed. Plain reposts show the original with a "shared" line. */
export function PostCard({
  post,
  linkToDetail = true,
}: {
  post: Post;
  linkToDetail?: boolean;
}) {
  if (isPlainRepost(post)) {
    return (
      <article
        className="glass glass-lift p-0"
        data-testid="post-card"
        data-post={post.id}
      >
        <p className="flex items-center gap-2 px-4 pt-3 text-xs font-medium text-muted sm:px-5">
          <Repeat2 className="size-3.5" />
          <Link
            href={`/app/social/u/${post.author?.username}`}
            className="hover:underline"
          >
            {post.author?.display_name}
          </Link>{" "}
          compartió
        </p>
        {post.original_post ? (
          <PostBody post={post.original_post} linkToDetail={linkToDetail} />
        ) : (
          <p className="px-5 py-6 text-sm text-muted">
            Esta publicación ya no está disponible.
          </p>
        )}
      </article>
    );
  }
  return (
    <article
      className="glass glass-lift p-0"
      data-testid="post-card"
      data-post={post.id}
    >
      <PostBody post={post} linkToDetail={linkToDetail} />
    </article>
  );
}

function PostBody({
  post,
  linkToDetail,
}: {
  post: Post;
  linkToDetail: boolean;
}) {
  const { userId } = useSocial();
  const own = post.author_id === userId;
  const [dialog, setDialog] = useState<
    null | "report" | "delete" | "edit" | "collect" | "quote" | "block"
  >(null);
  const del = useDeletePost();
  const mute = useMute(userId);
  const block = useBlock(userId);
  const qc = useQueryClient();
  const kind = KIND[post.kind];
  const author = post.author;

  return (
    <div className="space-y-3 p-4 sm:p-5">
      <header className="flex items-start gap-3">
        <Avatar profile={author} size={42} link />
        <div className="min-w-0 flex-1">
          {author && (
            <NameLine
              profile={author}
              sub={
                <Link
                  href={`/app/social/post/${post.id}`}
                  className="hover:underline"
                  title={new Date(post.created_at).toLocaleString("es-ES")}
                >
                  {timeAgo(post.created_at)}
                  {post.edited_at ? " · editado" : ""}
                </Link>
              }
            />
          )}
        </div>
        {post.audience === "followers" ? (
          <Users
            className="mt-1 size-3.5 text-muted"
            aria-label="Solo seguidores"
          />
        ) : (
          <Globe2
            className="mt-1 size-3.5 text-muted/60"
            aria-label="Pública"
          />
        )}
        <Menu
          testId="post-menu"
          items={[
            {
              label: "Copiar enlace",
              icon: <Link2 />,
              onSelect: () =>
                void navigator.clipboard
                  ?.writeText(postUrl(post.id))
                  .then(() => toast.success("Enlace copiado")),
            },
            {
              label: "Añadir a una colección",
              icon: <BookmarkPlus />,
              onSelect: () => setDialog("collect"),
              testId: "post-collect",
            },
            {
              label: "Editar",
              icon: <Pencil />,
              onSelect: () => setDialog("edit"),
              hidden: !own,
              testId: "post-edit",
            },
            {
              label: "Eliminar",
              icon: <Trash2 />,
              onSelect: () => setDialog("delete"),
              hidden: !own,
              danger: true,
              testId: "post-delete",
            },
            {
              label: `Silenciar a @${author?.username}`,
              icon: <VolumeX />,
              hidden: own,
              onSelect: () =>
                mute.mutate(
                  { id: post.author_id, mute: true },
                  {
                    onSuccess: () => {
                      toast.success("No verás sus publicaciones en tu feed");
                      void qc.invalidateQueries({ queryKey: postKeys.all });
                    },
                    onError: (e) => toast.error(socialErrorMessage(e)),
                  },
                ),
            },
            {
              label: `Bloquear a @${author?.username}`,
              icon: <Ban />,
              hidden: own,
              danger: true,
              onSelect: () => setDialog("block"),
            },
            {
              label: "Denunciar",
              icon: <Flag />,
              hidden: own,
              danger: true,
              onSelect: () => setDialog("report"),
              testId: "post-report",
            },
          ]}
        />
      </header>

      {(post.hidden || post.removed_at) && (
        <p className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-muted">
          <EyeOff className="size-3.5" />
          {post.removed_at
            ? "Retirada por moderación."
            : "Oculta mientras el equipo de moderación revisa varias denuncias."}
        </p>
      )}

      {kind && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-1 text-[11px] font-semibold text-accent">
          {kind.icon}
          {kind.label}
        </span>
      )}

      <SafetyNote flags={post.flags} />

      {post.body && <RichText text={post.body} />}

      <MediaGrid media={post.media} />

      {post.link_url && (
        <a
          href={post.link_url}
          target="_blank"
          rel="noopener noreferrer nofollow ugc"
          className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 transition hover:bg-white/[0.06]"
        >
          <span className="grid size-9 place-items-center rounded-lg bg-accent/10 text-accent">
            <ExternalLink className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-medium">
              {hostOf(post.link_url)}
            </span>
            <span className="block truncate text-[11.5px] text-muted">
              {post.link_url}
            </span>
          </span>
        </a>
      )}

      {post.kind === "poll" && post.poll?.length > 0 && <Poll post={post} />}

      {post.repost_of && post.original_post && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.02]">
          <QuotedPost post={post.original_post} />
        </div>
      )}
      {post.repost_of && !post.original_post && (
        <p className="rounded-2xl border border-white/10 px-4 py-3 text-xs text-muted">
          La publicación citada ya no está disponible.
        </p>
      )}

      {post.topics.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {post.topics.map((t) => (
            <Link
              key={t}
              href={topicHref(t)}
              className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[11.5px] font-medium text-accent hover:bg-accent/10"
            >
              #{topicLabel(t)}
            </Link>
          ))}
        </div>
      )}

      <Actions
        post={post}
        linkToDetail={linkToDetail}
        onQuote={() => setDialog("quote")}
      />

      <ReportDialog
        open={dialog === "report"}
        onOpenChange={(v) => !v && setDialog(null)}
        target="post"
        id={post.id}
        communityId={post.community_id}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(v) => !v && setDialog(null)}
        title="¿Eliminar la publicación?"
        description="Se borrarán también sus comentarios y me gusta. No se puede deshacer."
        confirmLabel="Eliminar"
        danger
        onConfirm={() =>
          del.mutate(post, {
            onSuccess: () => toast.success("Publicación eliminada"),
            onError: (e) => toast.error(socialErrorMessage(e)),
          })
        }
      />
      <ConfirmDialog
        open={dialog === "block"}
        onOpenChange={(v) => !v && setDialog(null)}
        title={`¿Bloquear a @${author?.username}?`}
        description="No podrá ver tu perfil ni escribirte, y dejaréis de seguiros. No se le avisa."
        confirmLabel="Bloquear"
        danger
        onConfirm={() =>
          block.mutate(
            { id: post.author_id, block: true },
            {
              onSuccess: () => {
                toast.success("Cuenta bloqueada");
                void qc.invalidateQueries({ queryKey: postKeys.all });
              },
              onError: (e) => toast.error(socialErrorMessage(e)),
            },
          )
        }
      />
      {dialog === "edit" && (
        <EditPostDialog post={post} onClose={() => setDialog(null)} />
      )}
      {dialog === "collect" && (
        <CollectionPicker
          itemType="post"
          itemId={post.id}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "quote" && (
        <QuoteDialog post={post} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

function QuotedPost({ post }: { post: Post }) {
  return (
    <Link
      href={`/app/social/post/${post.id}`}
      className="block space-y-2 p-3.5 hover:bg-white/[0.03]"
    >
      <div className="flex items-center gap-2">
        <Avatar profile={post.author} size={22} />
        <span className="truncate text-[13px] font-semibold">
          {post.author?.display_name}
        </span>
        <span className="truncate text-xs text-muted">
          @{post.author?.username} · {timeAgo(post.created_at)}
        </span>
      </div>
      {post.body && (
        <p className="line-clamp-4 text-[13.5px] whitespace-pre-wrap text-fg/85">
          {post.body}
        </p>
      )}
      {post.media.length > 0 && (
        <p className="text-xs text-muted">
          {post.media.length} archivo(s) adjunto(s)
        </p>
      )}
    </Link>
  );
}

function Poll({ post }: { post: Post }) {
  const vote = useVote();
  // Time of first render: enough to tell open from closed polls on screen.
  const [now] = useState(Date.now);
  const total = post.poll.reduce((s, o) => s + o.votes, 0);
  const closed =
    !post.poll_ends_at || new Date(post.poll_ends_at).getTime() <= now;
  const voted = post.my_vote != null;
  const showResults = voted || closed;
  const sorted = [...post.poll].sort((a, b) => a.idx - b.idx);
  return (
    <div className="space-y-2" data-testid="poll">
      {sorted.map((o) => {
        const pct = total ? Math.round((o.votes / total) * 100) : 0;
        const mine = post.my_vote === o.idx;
        return showResults ? (
          <div
            key={o.idx}
            className="relative overflow-hidden rounded-xl border border-white/10 px-3 py-2.5 text-[13px]"
          >
            <motion.div
              className={cn(
                "absolute inset-y-0 left-0",
                mine ? "bg-accent/25" : "bg-white/[0.07]",
              )}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
            <div className="relative flex justify-between gap-3">
              <span className={cn("font-medium", mine && "text-accent")}>
                {o.label}
              </span>
              <span className="font-semibold tabular-nums">{pct}%</span>
            </div>
          </div>
        ) : (
          <button
            key={o.idx}
            type="button"
            disabled={vote.isPending}
            onClick={() =>
              vote.mutate(
                { id: post.id, idx: o.idx },
                { onError: (e) => toast.error(socialErrorMessage(e)) },
              )
            }
            className="w-full rounded-xl border border-accent/30 px-3 py-2.5 text-left text-[13px] font-medium text-accent transition hover:bg-accent/10"
            data-testid="poll-option"
          >
            {o.label}
          </button>
        );
      })}
      <p className="text-xs text-muted">
        {total} {total === 1 ? "voto" : "votos"} ·{" "}
        {closed
          ? "Encuesta finalizada"
          : `Termina ${timeAgoFuture(post.poll_ends_at!)}`}
      </p>
    </div>
  );
}

function timeAgoFuture(iso: string) {
  const h = Math.max(
    0,
    Math.round((new Date(iso).getTime() - Date.now()) / 3600000),
  );
  if (h < 1) return "en menos de 1 h";
  if (h < 24) return `en ${h} h`;
  return `en ${Math.round(h / 24)} d`;
}

function Actions({
  post,
  linkToDetail,
  onQuote,
}: {
  post: Post;
  linkToDetail: boolean;
  onQuote: () => void;
}) {
  const { userId } = useSocial();
  const like = useLike();
  const save = useSave();
  const repost = useRepost();
  const btn =
    "flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-medium text-muted transition hover:bg-white/[0.06] hover:text-fg [&_svg]:size-[17px]";
  const canRepost = post.audience === "public" && !post.community_id;
  const comments = (
    <>
      <MessageCircle />
      {post.comment_count > 0 && compact(post.comment_count)}
    </>
  );
  return (
    <div
      className="-mx-2 flex items-center justify-between pt-1"
      role="group"
      aria-label="Acciones"
    >
      {linkToDetail ? (
        <Link
          href={`/app/social/post/${post.id}`}
          className={btn}
          aria-label={`Comentarios (${post.comment_count})`}
        >
          {comments}
        </Link>
      ) : (
        <span className={btn}>{comments}</span>
      )}
      {canRepost ? (
        <Menu
          label="Compartir en tu perfil"
          align="left"
          icon={
            <span
              className={cn(
                "flex items-center gap-1.5 text-[12.5px] font-medium",
                post.reposted_by_me && "text-emerald",
              )}
            >
              <Repeat2 className="size-[17px]" />
              {post.repost_count > 0 && compact(post.repost_count)}
            </span>
          }
          buttonClassName="h-9 w-auto px-2.5 rounded-xl"
          testId="repost-menu"
          items={[
            {
              label: post.reposted_by_me ? "Deshacer repost" : "Repostear",
              icon: <Repeat2 />,
              testId: "repost",
              onSelect: () =>
                repost.mutate(
                  { id: post.id, repost: !post.reposted_by_me, me: userId },
                  {
                    onSuccess: () =>
                      toast.success(
                        post.reposted_by_me
                          ? "Repost eliminado"
                          : "Compartido en tu perfil",
                      ),
                    onError: (e) => toast.error(socialErrorMessage(e)),
                  },
                ),
            },
            {
              label: "Citar",
              icon: <Quote />,
              onSelect: onQuote,
              testId: "quote",
            },
          ]}
        />
      ) : (
        <span
          className={cn(btn, "opacity-40")}
          title="Solo se pueden compartir publicaciones públicas"
        >
          <Repeat2 />
        </span>
      )}
      <button
        type="button"
        className={cn(btn, post.liked_by_me && "text-danger hover:text-danger")}
        aria-pressed={post.liked_by_me}
        aria-label="Me gusta"
        data-testid="like"
        onClick={() =>
          like.mutate(
            { id: post.id, like: !post.liked_by_me },
            { onError: (e) => toast.error(socialErrorMessage(e)) },
          )
        }
      >
        <motion.span
          key={String(post.liked_by_me)}
          initial={{ scale: post.liked_by_me ? 0.6 : 1 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 18 }}
        >
          <Heart
            className={cn("size-[17px]", post.liked_by_me && "fill-current")}
          />
        </motion.span>
        <span data-testid="like-count">
          {post.like_count > 0 ? compact(post.like_count) : ""}
        </span>
      </button>
      <button
        type="button"
        className={cn(btn, post.saved_by_me && "text-accent hover:text-accent")}
        aria-pressed={post.saved_by_me}
        aria-label="Guardar"
        data-testid="save"
        onClick={() =>
          save.mutate(
            { id: post.id, save: !post.saved_by_me },
            {
              onSuccess: () =>
                toast.success(
                  post.saved_by_me ? "Quitado de Guardados" : "Guardado",
                ),
              onError: (e) => toast.error(socialErrorMessage(e)),
            },
          )
        }
      >
        <Bookmark className={cn(post.saved_by_me && "fill-current")} />
      </button>
      <button
        type="button"
        className={btn}
        aria-label="Compartir"
        onClick={() => void sharePost(post.id)}
      >
        <Share2 />
      </button>
    </div>
  );
}
