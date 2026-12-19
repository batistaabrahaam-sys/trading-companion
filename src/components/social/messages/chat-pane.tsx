"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Flag,
  Info,
  Loader2,
  MessageSquareOff,
  Search,
  Trash2,
  UserRound,
  UsersRound,
  WifiOff,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  type Conversation,
  type Message,
  type MessagePage,
  convTitle,
  markRead,
  msgKeys,
  sendMessage,
  useConvActions,
  useConversation,
  useConversationLive,
  useMessageActions,
  useMessages,
  useSearchMessages,
} from "@/lib/social/messages";
import { useBlock, useRelationship } from "@/lib/social/people";
import type { ReportTarget } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { ReportDialog } from "../report-dialog";
import { ChatComposer } from "./chat-composer";
import { GroupInfoDialog } from "./group-info-dialog";
import { MessageBubble } from "./message-bubble";

const FOREVER = "3000-01-01T00:00:00Z";
const HOUR = 3600_000;

export function GroupAvatar({ size = 44 }: { size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full border border-white/10 bg-gradient-to-br from-accent/30 to-orange/25 text-fg"
      style={{ width: size, height: size }}
    >
      <UsersRound className="size-5" />
    </span>
  );
}

function BackLink() {
  return (
    <Link
      href="/app/social/messages"
      aria-label="Volver a los chats"
      className="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-white/[0.06] hover:text-fg md:hidden"
    >
      <ArrowLeft className="size-4" />
    </Link>
  );
}

export function ChatPane({ id }: { id: string }) {
  const conv = useConversation(id);
  if (conv.isPending)
    return (
      <div className="flex h-full flex-col gap-3 p-4">
        <Skeleton className="h-12" />
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="ml-auto h-12 w-1/2" />
        <Skeleton className="h-10 w-1/3" />
      </div>
    );
  if (conv.isError)
    return (
      <div className="grid h-full place-items-center p-6">
        <ErrorState
          message={socialErrorMessage(conv.error)}
          onRetry={() => void conv.refetch()}
        />
      </div>
    );
  if (!conv.data)
    return (
      <div className="flex h-full flex-col">
        <div className="p-2">
          <BackLink />
        </div>
        <div className="grid flex-1 place-items-center p-6">
          <EmptyState
            icon={<MessageSquareOff />}
            title="Chat no disponible"
            description="Puede que lo hayas eliminado, que hayas salido del grupo o que ya no exista."
          />
        </div>
      </div>
    );
  return <Chat conv={conv.data} />;
}

const day = (iso: string) => new Date(iso).toDateString();

function dayLabel(iso: string, now: number) {
  const d = new Date(iso);
  if (d.toDateString() === new Date(now).toDateString()) return "Hoy";
  if (d.toDateString() === new Date(now - 24 * HOUR).toDateString())
    return "Ayer";
  return d.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year:
      d.getFullYear() === new Date(now).getFullYear() ? undefined : "numeric",
  });
}

/** Flattened, oldest-first messages plus their reactions and reply targets. */
function useThread(pages: MessagePage[] | undefined) {
  return useMemo(() => {
    const seen = new Set<string>();
    const list: Message[] = [];
    const reactions: MessagePage["reactions"] = {};
    const replies: MessagePage["replies"] = {};
    for (const p of pages ?? []) {
      Object.assign(reactions, p.reactions);
      Object.assign(replies, p.replies);
      for (const m of p.messages) {
        if (seen.has(m.id)) continue;
        seen.add(m.id);
        list.push(m);
      }
    }
    list.reverse();
    for (const m of list) replies[m.id] = m;
    return { list, reactions, replies };
  }, [pages]);
}

/** Marks the chat as read while it is open and visible, a moment after new messages arrive. */
function useAutoRead(
  convId: string,
  enabled: boolean,
  newestOther: string | undefined,
  lastRead: string | undefined,
) {
  const qc = useQueryClient();
  useEffect(() => {
    if (
      !enabled ||
      !newestOther ||
      (lastRead && Date.parse(newestOther) <= Date.parse(lastRead))
    )
      return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(t);
      t = setTimeout(() => {
        void markRead(convId).then(() => {
          void qc.invalidateQueries({ queryKey: ["social", "unread"] });
          void qc.invalidateQueries({ queryKey: ["social", "conversations"] });
          void qc.invalidateQueries({
            queryKey: msgKeys.conv(convId),
            exact: true,
          });
        });
      }, 500);
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", run);
    };
  }, [convId, enabled, newestOther, lastRead, qc]);
}

function SearchResults({
  convId,
  q,
  onPick,
  names,
}: {
  convId: string;
  q: string;
  onPick: (id: string) => void;
  names: (id: string | null) => string;
}) {
  const res = useSearchMessages(convId, q);
  if (q.trim().length < 2)
    return (
      <p className="p-6 text-center text-[12px] text-muted">
        Escribe al menos 2 letras.
      </p>
    );
  if (res.isPending) return <Skeleton className="m-4 h-24" />;
  if (res.isError)
    return (
      <ErrorState
        message={socialErrorMessage(res.error)}
        onRetry={() => void res.refetch()}
      />
    );
  if (!res.data.length)
    return (
      <p className="p-6 text-center text-[12px] text-muted">
        Ningún mensaje coincide.
      </p>
    );
  return (
    <ul className="space-y-1 p-3" data-testid="chat-search-results">
      {res.data.map((m) => (
        <li key={m.id}>
          <button
            type="button"
            onClick={() => onPick(m.id)}
            className="w-full rounded-xl px-3 py-2 text-left hover:bg-white/[0.05]"
          >
            <span className="flex justify-between text-[11px] text-muted">
              <span>{names(m.sender_id)}</span>
              <span>
                {new Date(m.created_at).toLocaleString("es-ES", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </span>
            </span>
            <span className="line-clamp-2 text-[13px]">{m.body}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Chat({ conv }: { conv: Conversation }) {
  const { userId } = useSocial();
  const router = useRouter();
  const qc = useQueryClient();
  const [now] = useState(Date.now);
  const msgs = useMessages(conv.id);
  const live = useConversationLive(conv.id, userId);
  const { remove, react } = useMessageActions(conv.id);
  const actions = useConvActions(conv.id);
  const { list, reactions, replies } = useThread(msgs.data?.pages);

  const mine = conv.members.find((m) => m.user_id === userId);
  const others = conv.members.filter((m) => m.user_id !== userId);
  const direct = conv.kind === "direct";
  const other = direct ? others[0] : undefined;
  const rel = useRelationship(userId, other?.user_id);
  const block = useBlock(userId);
  const isAdmin = mine?.role === "owner" || mine?.role === "admin";
  const muted = !!mine?.muted_until && Date.parse(mine.muted_until) > now;

  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState("");
  const [info, setInfo] = useState(false);
  const [report, setReport] = useState<{
    target: ReportTarget;
    id: string;
  } | null>(null);
  const [confirm, setConfirm] = useState<"clear" | "block" | null>(null);
  const [deleting, setDeleting] = useState<Message | null>(null);

  const people = useMemo(
    () => new Map(conv.members.map((m) => [m.user_id, m.profile])),
    [conv.members],
  );
  const nameOf = (id: string | null) =>
    id === userId
      ? "Tú"
      : ((id && people.get(id)?.display_name) ?? "Antiguo miembro");
  const title = convTitle(conv, other?.profile);

  const requestForMe = mine?.state === "request";
  const theyHaveRequest = other?.state === "request";
  const sentByMe = list.some((m) => m.sender_id === userId && !m.pending);
  const unavailable = direct && (!other || !other.profile);
  const blockedByMe = !!rel.data?.blocked;
  const composerOff =
    unavailable || blockedByMe || requestForMe || (theyHaveRequest && sentByMe);

  const newestOther = [...list]
    .reverse()
    .find((m) => m.sender_id !== userId && !m.pending)?.created_at;
  useAutoRead(
    conv.id,
    !requestForMe && mine?.state === "active",
    newestOther,
    mine?.last_read_at,
  );

  // read receipt on my latest message
  const lastMine = [...list]
    .reverse()
    .find((m) => m.sender_id === userId && !m.pending && !m.deleted_at);
  let receipt: string | null = null;
  if (lastMine) {
    const at = Date.parse(lastMine.created_at);
    const seen = others.filter(
      (m) => m.state === "active" && Date.parse(m.last_read_at) >= at,
    ).length;
    receipt = direct
      ? seen
        ? "Visto"
        : "Enviado"
      : seen
        ? `Visto por ${seen}`
        : "Enviado";
  }

  const typingNames = live.typingIds
    .map((id) => people.get(id)?.display_name)
    .filter(Boolean) as string[];
  const typingText = !typingNames.length
    ? null
    : direct
      ? "escribiendo…"
      : typingNames.length === 1
        ? `${typingNames[0]} está escribiendo…`
        : "Varias personas están escribiendo…";

  /* ---------------------------- scrolling ---------------------------- */
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prevFirst = useRef<string | null>(null);
  const prevHeight = useRef(0);
  const firstId = list[0]?.id ?? null;
  const lastId = list[list.length - 1]?.id ?? null;
  const lastIsMine = list[list.length - 1]?.sender_id === userId;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (
      prevFirst.current &&
      firstId !== prevFirst.current &&
      !atBottom.current
    ) {
      // older messages were added on top: keep what was on screen in place
      el.scrollTop += el.scrollHeight - prevHeight.current;
    } else if (atBottom.current || lastIsMine) {
      el.scrollTop = el.scrollHeight;
      atBottom.current = true;
    }
    prevFirst.current = firstId;
    prevHeight.current = el.scrollHeight;
  }, [firstId, lastId, lastIsMine]);

  // images and audio change the height after they load
  useEffect(() => {
    const el = box.current;
    const inner = content.current;
    if (!el || !inner || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      if (atBottom.current) el.scrollTop = el.scrollHeight;
      prevHeight.current = el.scrollHeight;
    });
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  function jumpTo(id: string) {
    setSearching(false);
    setQ("");
    requestAnimationFrame(() => {
      const el = document.getElementById(`msg-${id}`);
      if (!el) {
        toast(
          "Ese mensaje es más antiguo. Pulsa «Cargar anteriores» para llegar a él.",
        );
        return;
      }
      atBottom.current = false;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.classList.add("ring-2", "ring-accent/50");
      setTimeout(() => el.classList.remove("ring-2", "ring-accent/50"), 1600);
    });
  }

  const fail = (e: unknown) => toast.error(socialErrorMessage(e));
  const leaveChat = () => router.push("/app/social/messages");
  const mute = (until: string | null) =>
    actions.mute.mutate(
      { userId, until },
      {
        onSuccess: () =>
          toast.success(until ? "Chat silenciado" : "Notificaciones activadas"),
        onError: fail,
      },
    );

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="chat-pane">
      {/* header */}
      <header className="flex items-center gap-2.5 border-b border-white/6 px-2.5 py-2">
        <BackLink />
        {direct ? (
          <Avatar profile={other?.profile} size={38} link={!!other?.profile} />
        ) : (
          <GroupAvatar size={38} />
        )}
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-[14px] font-semibold"
            data-testid="chat-title"
          >
            {title}
          </p>
          <p
            className={cn(
              "truncate text-[11.5px]",
              typingText ? "text-accent" : "text-muted",
            )}
            aria-live="polite"
            data-testid="chat-status"
          >
            {typingText ??
              (direct
                ? other?.profile
                  ? `@${other.profile.username}`
                  : ""
                : `${conv.member_count} miembros`)}
          </p>
        </div>
        {muted ? (
          <BellOff className="size-4 text-muted" aria-label="Silenciado" />
        ) : null}
        <Button
          size="icon"
          variant="ghost"
          aria-label="Buscar en el chat"
          onClick={() => setSearching((v) => !v)}
          data-testid="chat-search"
        >
          <Search />
        </Button>
        <Menu
          testId="chat-menu"
          items={[
            {
              label: "Información del grupo",
              icon: <Info />,
              hidden: direct,
              onSelect: () => setInfo(true),
              testId: "chat-info",
            },
            {
              label: "Ver perfil",
              icon: <UserRound />,
              hidden: !other?.profile,
              href: other?.profile
                ? `/app/social/u/${other.profile.username}`
                : undefined,
            },
            {
              label: "Silenciar 8 horas",
              icon: <BellOff />,
              hidden: muted,
              onSelect: () =>
                mute(new Date(Date.now() + 8 * HOUR).toISOString()),
              testId: "chat-mute",
            },
            {
              label: "Silenciar 1 semana",
              icon: <BellOff />,
              hidden: muted,
              onSelect: () =>
                mute(new Date(Date.now() + 168 * HOUR).toISOString()),
            },
            {
              label: "Silenciar siempre",
              icon: <BellOff />,
              hidden: muted,
              onSelect: () => mute(FOREVER),
            },
            {
              label: "Activar notificaciones",
              icon: <Bell />,
              hidden: !muted,
              onSelect: () => mute(null),
              testId: "chat-unmute",
            },
            {
              label: "Eliminar chat para mí",
              icon: <Trash2 />,
              danger: true,
              onSelect: () => setConfirm("clear"),
              testId: "chat-clear",
            },
            {
              label: "Bloquear",
              icon: <Ban />,
              danger: true,
              hidden: !other?.profile || blockedByMe,
              onSelect: () => setConfirm("block"),
              testId: "chat-block",
            },
            {
              label: "Denunciar cuenta",
              icon: <Flag />,
              danger: true,
              hidden: !other?.profile,
              onSelect: () =>
                other && setReport({ target: "user", id: other.user_id }),
            },
          ]}
        />
      </header>

      {searching ? (
        <div className="flex items-center gap-2 border-b border-white/6 px-3 py-2">
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar mensajes"
            aria-label="Buscar mensajes"
            className="h-9"
            data-testid="chat-search-input"
          />
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Cerrar búsqueda"
            onClick={() => (setSearching(false), setQ(""))}
          >
            <X />
          </Button>
        </div>
      ) : null}

      {live.state === "offline" ? (
        <p
          className="flex items-center justify-center gap-2 bg-orange/10 px-3 py-1.5 text-[12px] text-orange"
          role="status"
          data-testid="chat-offline"
        >
          <WifiOff className="size-3.5" /> Sin conexión en tiempo real.
          Reconectando…
        </p>
      ) : live.state === "connecting" && !msgs.isPending ? (
        <p
          className="flex items-center justify-center gap-2 px-3 py-1 text-[11px] text-muted"
          role="status"
        >
          <Loader2 className="size-3 animate-spin" /> Conectando…
        </p>
      ) : null}

      {/* messages */}
      {searching ? (
        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
          <SearchResults
            convId={conv.id}
            q={q}
            onPick={jumpTo}
            names={nameOf}
          />
        </div>
      ) : (
        <div
          ref={box}
          className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-3 py-3"
          onScroll={(e) => {
            const el = e.currentTarget;
            atBottom.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 120;
          }}
          data-testid="chat-messages"
        >
          <div ref={content} className="space-y-1.5">
            {msgs.isPending ? (
              <div className="space-y-3">
                <Skeleton className="h-10 w-1/2" />
                <Skeleton className="ml-auto h-10 w-1/3" />
                <Skeleton className="h-14 w-2/3" />
              </div>
            ) : msgs.isError ? (
              <ErrorState
                message={socialErrorMessage(msgs.error)}
                onRetry={() => void msgs.refetch()}
              />
            ) : (
              <>
                {msgs.hasNextPage ? (
                  <div className="flex justify-center pb-2">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => void msgs.fetchNextPage()}
                      disabled={msgs.isFetchingNextPage}
                    >
                      {msgs.isFetchingNextPage ? (
                        <Loader2 className="animate-spin" />
                      ) : null}
                      Cargar anteriores
                    </Button>
                  </div>
                ) : null}
                {!list.length ? (
                  <p className="mx-auto max-w-xs py-10 text-center text-[12.5px] text-muted">
                    Aún no hay mensajes. Nunca compartas contraseñas, códigos de
                    verificación ni datos de tu bróker.
                  </p>
                ) : null}
                {list.map((m, i) => {
                  const prev = list[i - 1];
                  const newDay =
                    !prev || day(prev.created_at) !== day(m.created_at);
                  const showSender =
                    !direct &&
                    m.sender_id !== userId &&
                    (newDay ||
                      !prev ||
                      prev.sender_id !== m.sender_id ||
                      prev.kind === "system");
                  const rx = reactions[m.id] ?? [];
                  return (
                    <div
                      key={m.id}
                      id={`msg-${m.id}`}
                      className="rounded-2xl transition-shadow"
                    >
                      {newDay ? (
                        <p className="py-2 text-center text-[11px] font-medium text-muted capitalize">
                          {dayLabel(m.created_at, now)}
                        </p>
                      ) : null}
                      <MessageBubble
                        m={m}
                        mine={m.sender_id === userId}
                        sender={m.sender_id ? people.get(m.sender_id) : null}
                        showSender={showSender}
                        replyTo={m.reply_to ? replies[m.reply_to] : undefined}
                        replyAuthor={
                          m.reply_to
                            ? nameOf(replies[m.reply_to]?.sender_id ?? null)
                            : undefined
                        }
                        reactions={rx}
                        myEmoji={
                          rx.find((r) => r.user_id === userId)?.emoji ?? null
                        }
                        receipt={m.id === lastMine?.id ? receipt : null}
                        canDelete={
                          !m.pending &&
                          (m.sender_id === userId || (!direct && isAdmin))
                        }
                        onReply={() => setReplyTo(m)}
                        onReact={(emoji) =>
                          react.mutate(
                            {
                              m,
                              emoji,
                              mine:
                                rx.find((r) => r.user_id === userId)?.emoji ??
                                null,
                              userId,
                            },
                            { onError: fail },
                          )
                        }
                        onDelete={() => setDeleting(m)}
                        onReport={() =>
                          setReport({ target: "message", id: m.id })
                        }
                      />
                    </div>
                  );
                })}
                {typingText && !direct ? (
                  <p className="px-9 text-[11px] text-muted">{typingText}</p>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}

      {/* banners + composer */}
      {requestForMe ? (
        <div
          className="space-y-2.5 border-t border-white/6 p-3 text-center"
          data-testid="request-banner"
        >
          <p className="text-[12.5px] text-fg/85">
            <span className="font-semibold">{title}</span> quiere enviarte un
            mensaje. No sabrá si lo has leído hasta que aceptes. Desconfía de
            quien prometa ganancias o te pida dinero o datos.
          </p>
          <div className="flex justify-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirm("block")}
              disabled={!other?.profile}
            >
              Bloquear
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirm("clear")}
              data-testid="request-delete"
            >
              Eliminar
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={actions.accept.isPending}
              onClick={() =>
                actions.accept.mutate(undefined, {
                  onSuccess: () => toast.success("Solicitud aceptada"),
                  onError: fail,
                })
              }
              data-testid="request-accept-chat"
            >
              Aceptar
            </Button>
          </div>
        </div>
      ) : (
        <>
          {unavailable ? (
            <p className="border-t border-white/6 px-3 py-2 text-center text-[12px] text-muted">
              Esta cuenta ya no está disponible.
            </p>
          ) : blockedByMe ? (
            <div className="flex items-center justify-center gap-2 border-t border-white/6 px-3 py-2 text-[12px] text-muted">
              Has bloqueado a esta cuenta.
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  other &&
                  block.mutate(
                    { id: other.user_id, block: false },
                    { onError: fail },
                  )
                }
              >
                Desbloquear
              </Button>
            </div>
          ) : theyHaveRequest ? (
            <p
              className="border-t border-white/6 px-3 py-2 text-center text-[12px] text-muted"
              data-testid="request-pending"
            >
              {sentByMe
                ? `Solicitud enviada. Podrás seguir escribiendo cuando ${title} la acepte.`
                : `${title} no te sigue: tu primer mensaje le llegará como solicitud y solo podrás enviar uno hasta que lo acepte.`}
            </p>
          ) : null}
          <ChatComposer
            onSend={(out) => sendMessage(qc, userId, conv.id, out)}
            disabled={composerOff}
            replyTo={replyTo}
            replyAuthor={replyTo ? nameOf(replyTo.sender_id) : undefined}
            onCancelReply={() => setReplyTo(null)}
            onTyping={live.sendTyping}
            onSent={() => {
              atBottom.current = true;
            }}
          />
        </>
      )}

      {!direct && info ? (
        <GroupInfoDialog conv={conv} open={info} onOpenChange={setInfo} />
      ) : null}
      {report ? (
        <ReportDialog
          open
          onOpenChange={(v) => !v && setReport(null)}
          target={report.target}
          id={report.id}
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="¿Eliminar este mensaje?"
        description="Se eliminará para todas las personas del chat."
        confirmLabel="Eliminar"
        danger
        onConfirm={() => deleting && remove.mutate(deleting, { onError: fail })}
      />
      <ConfirmDialog
        open={confirm === "clear"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={
          requestForMe ? "¿Eliminar la solicitud?" : "¿Eliminar este chat?"
        }
        description={
          requestForMe
            ? "Desaparecerá de tus solicitudes. La otra persona no podrá enviarte más mensajes salvo que la sigas."
            : "Se borrará el historial solo para ti. Si llegan mensajes nuevos, el chat volverá a aparecer."
        }
        confirmLabel="Eliminar"
        danger
        onConfirm={() =>
          actions.clear.mutate(
            { userId },
            { onSuccess: leaveChat, onError: fail },
          )
        }
      />
      <ConfirmDialog
        open={confirm === "block"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={`¿Bloquear a ${title}?`}
        description="No podrá ver tu perfil ni escribirte. No se le avisará."
        confirmLabel="Bloquear"
        danger
        onConfirm={() =>
          other &&
          block.mutate(
            { id: other.user_id, block: true },
            {
              onSuccess: () => {
                toast.success("Cuenta bloqueada");
                leaveChat();
              },
              onError: fail,
            },
          )
        }
      />
    </div>
  );
}
