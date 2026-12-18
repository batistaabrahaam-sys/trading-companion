"use client";

import { useState } from "react";
import {
  Flag,
  Heart,
  Loader2,
  MessageCircle,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { compact, timeAgo } from "@/lib/social/format";
import {
  type Comment,
  type Post,
  useCommentActions,
  useComments,
  useMyCommentLikes,
} from "@/lib/social/posts";
import { Avatar } from "../avatar";
import { RichText } from "../rich-text";
import { SafetyNote } from "../safety-note";
import { ReportDialog } from "../report-dialog";
import { cn } from "@/lib/utils";

function CommentForm({
  post,
  parent,
  onDone,
  autoFocus,
}: {
  post: Post;
  parent: Comment | null;
  onDone?: () => void;
  autoFocus?: boolean;
}) {
  const { profile } = useSocial();
  const { add } = useCommentActions(post.id);
  const [body, setBody] = useState(
    parent ? `@${parent.author?.username} ` : "",
  );
  const submit = () =>
    add.mutate(
      { body: body.trim(), parentId: parent?.id ?? null },
      {
        onSuccess: () => {
          setBody("");
          onDone?.();
        },
        onError: (e) => toast.error(socialErrorMessage(e)),
      },
    );
  return (
    <form
      className="flex items-start gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (body.trim()) submit();
      }}
    >
      <Avatar profile={profile} size={30} className="mt-1" />
      <Textarea
        value={body}
        autoFocus={autoFocus}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && body.trim())
            submit();
        }}
        maxLength={1000}
        rows={1}
        placeholder={parent ? "Escribe tu respuesta…" : "Añade un comentario…"}
        className="min-h-10 flex-1 resize-none py-2"
        data-testid="comment-input"
      />
      <Button
        type="submit"
        variant="primary"
        size="icon"
        aria-label="Enviar comentario"
        disabled={!body.trim() || add.isPending}
        data-testid="comment-send"
      >
        {add.isPending ? <Loader2 className="animate-spin" /> : <Send />}
      </Button>
    </form>
  );
}

function CommentItem({
  c,
  post,
  liked,
  isReply,
}: {
  c: Comment;
  post: Post;
  liked: boolean;
  isReply?: boolean;
}) {
  const { userId } = useSocial();
  const { remove, like } = useCommentActions(post.id);
  const [replying, setReplying] = useState(false);
  const [showReplies, setShowReplies] = useState(false);
  const [report, setReport] = useState(false);
  const canDelete = c.author_id === userId || post.author_id === userId;
  return (
    <li className="space-y-2" data-testid="comment">
      <div className="flex gap-2.5">
        <Avatar profile={c.author} size={isReply ? 26 : 32} link />
        <div className="min-w-0 flex-1">
          <div
            className={cn(
              "rounded-2xl bg-white/[0.04] px-3.5 py-2.5",
              c.hidden && "opacity-60",
            )}
          >
            <p className="flex items-center gap-1.5 text-[12.5px]">
              <span className="font-semibold">{c.author?.display_name}</span>
              <span className="text-muted">
                @{c.author?.username} · {timeAgo(c.created_at)}
                {c.edited_at ? " · editado" : ""}
              </span>
            </p>
            {c.flags.length > 0 && (
              <div className="my-1.5">
                <SafetyNote flags={c.flags} />
              </div>
            )}
            <RichText
              text={c.body}
              className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words text-fg/90"
            />
          </div>
          <div className="mt-1 flex items-center gap-1 pl-1 text-[11.5px] text-muted">
            <button
              type="button"
              className={cn(
                "flex items-center gap-1 rounded-lg px-1.5 py-1 hover:text-fg",
                liked && "text-danger",
              )}
              aria-pressed={liked}
              aria-label="Me gusta"
              onClick={() =>
                like.mutate(
                  { id: c.id, like: !liked },
                  { onError: (e) => toast.error(socialErrorMessage(e)) },
                )
              }
            >
              <Heart className={cn("size-3.5", liked && "fill-current")} />
              {c.like_count > 0 && compact(c.like_count)}
            </button>
            {post.comments_policy !== "off" && (
              <button
                type="button"
                className="flex items-center gap-1 rounded-lg px-1.5 py-1 hover:text-fg"
                onClick={() => setReplying((v) => !v)}
                data-testid="reply"
              >
                <MessageCircle className="size-3.5" /> Responder
              </button>
            )}
            <Menu
              items={[
                {
                  label: "Eliminar comentario",
                  icon: <Trash2 />,
                  danger: true,
                  hidden: !canDelete,
                  onSelect: () =>
                    remove.mutate(c.id, {
                      onSuccess: () => toast.success("Comentario eliminado"),
                      onError: (e) => toast.error(socialErrorMessage(e)),
                    }),
                },
                {
                  label: "Denunciar",
                  icon: <Flag />,
                  danger: true,
                  hidden: c.author_id === userId,
                  onSelect: () => setReport(true),
                },
              ]}
              buttonClassName="size-6"
            />
          </div>
          {replying && (
            <div className="mt-2">
              <CommentForm
                post={post}
                parent={c}
                autoFocus
                onDone={() => {
                  setReplying(false);
                  setShowReplies(true);
                }}
              />
            </div>
          )}
          {!isReply && c.reply_count > 0 && (
            <div className="mt-1.5">
              {showReplies ? (
                <Replies post={post} parent={c} />
              ) : (
                <button
                  type="button"
                  className="pl-1 text-xs font-medium text-accent hover:underline"
                  onClick={() => setShowReplies(true)}
                >
                  Ver {c.reply_count}{" "}
                  {c.reply_count === 1 ? "respuesta" : "respuestas"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <ReportDialog
        open={report}
        onOpenChange={setReport}
        target="comment"
        id={c.id}
        communityId={post.community_id}
      />
    </li>
  );
}

function Replies({ post, parent }: { post: Post; parent: Comment }) {
  const q = useComments(post.id, parent.id);
  const list = q.data?.pages.flat() ?? [];
  const likes = useMyCommentLikes(list.map((c) => c.id));
  if (q.isPending)
    return <p className="pl-1 text-xs text-muted">Cargando respuestas…</p>;
  return (
    <ul className="space-y-3 border-l border-white/8 pl-3">
      {list.map((c) => (
        <CommentItem
          key={c.id}
          c={c}
          post={post}
          liked={likes.data?.has(c.id) ?? false}
          isReply
        />
      ))}
      {q.hasNextPage && (
        <button
          type="button"
          className="text-xs text-accent"
          onClick={() => void q.fetchNextPage()}
        >
          Más respuestas
        </button>
      )}
    </ul>
  );
}

/** Comment thread of a post: comments and one level of replies, 20 at a time. */
export function Comments({ post }: { post: Post }) {
  const { userId } = useSocial();
  const q = useComments(post.id, null);
  const list = q.data?.pages.flat() ?? [];
  const likes = useMyCommentLikes(list.map((c) => c.id));
  const closed = post.comments_policy === "off" && post.author_id !== userId;
  return (
    <section className="glass space-y-4 p-4 sm:p-5" aria-label="Comentarios">
      <h2 className="font-display text-sm font-semibold">
        Comentarios · {post.comment_count}
      </h2>
      {closed ? (
        <p className="text-xs text-muted">
          Los comentarios están desactivados en esta publicación.
        </p>
      ) : (
        <CommentForm post={post} parent={null} />
      )}
      {q.isPending ? (
        <div className="skeleton h-16 rounded-xl" />
      ) : list.length === 0 ? (
        <p className="py-2 text-center text-xs text-muted">
          Sé la primera persona en comentar.
        </p>
      ) : (
        <ul className="space-y-4">
          {list.map((c) => (
            <CommentItem
              key={c.id}
              c={c}
              post={post}
              liked={likes.data?.has(c.id) ?? false}
            />
          ))}
        </ul>
      )}
      {q.hasNextPage && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
        >
          {q.isFetchingNextPage && <Loader2 className="animate-spin" />} Más
          comentarios
        </Button>
      )}
    </section>
  );
}
