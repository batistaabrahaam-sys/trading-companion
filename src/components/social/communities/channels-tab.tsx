"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  Lock,
  Pencil,
  Pin,
  Plus,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import {
  CHANNEL_KINDS,
  type Channel,
  type ChannelMessage,
  type ChannelPage,
  type CommunityState,
  can,
  comKeys,
  markChannelRead,
  sendChannelMessage,
  useChannelActions,
  useChannelLive,
  useChannelMessageActions,
  useChannelMessages,
  useChannels,
  useChannelUnread,
  usePinnedMessages,
  useProfiles,
} from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import type { MessagePage } from "@/lib/social/messages";
import { cn } from "@/lib/utils";
import { ReportDialog } from "../report-dialog";
import { ChatComposer } from "../messages/chat-composer";
import { MessageBubble } from "../messages/message-bubble";
import { ChannelIcon } from "./community-bits";
import { JoinButton } from "./communities-view";

const HOUR = 3600_000;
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

function useHref() {
  const pathname = usePathname();
  const params = useSearchParams();
  return (channel: string | null) => {
    const sp = new URLSearchParams(params);
    sp.set("tab", "channels");
    if (channel) sp.set("channel", channel);
    else sp.delete("channel");
    return `${pathname}?${sp}`;
  };
}

/** Channel list beside the open channel (one at a time on phones, like Messenger). */
export function ChannelsTab({ state }: { state: CommunityState }) {
  const { community, me, myRole } = state;
  const params = useSearchParams();
  const href = useHref();
  const isMember = me?.status === "active";
  const channels = useChannels(community.id);
  const unread = useChannelUnread(community.id, isMember);
  const [editing, setEditing] = useState<Channel | "new" | null>(null);
  const manage = can(me, myRole, "manage_channels");

  const list = channels.data ?? [];
  const param = params.get("channel");
  const selected = list.find((c) => c.id === param) ?? list[0];

  return (
    <div
      className="glass flex h-[calc(100dvh-15.5rem)] min-h-[420px] overflow-hidden !rounded-3xl p-0 md:h-[calc(100dvh-26.5rem)] lg:h-[calc(100dvh-20rem)]"
      data-testid="channels-tab"
    >
      <aside
        className={cn(
          "w-full shrink-0 border-white/6 md:block md:w-[240px] md:border-r",
          param && "hidden",
        )}
      >
        <div className="flex items-center justify-between px-3 pt-3 pb-1.5">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            Canales
          </p>
          {manage ? (
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Nuevo canal"
              onClick={() => setEditing("new")}
              data-testid="channel-new"
            >
              <Plus />
            </Button>
          ) : null}
        </div>
        {channels.isPending ? (
          <div className="space-y-1.5 p-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : channels.isError ? (
          <div className="p-2">
            <ErrorState
              message={socialErrorMessage(channels.error)}
              onRetry={() => void channels.refetch()}
            />
          </div>
        ) : (
          <ul className="space-y-0.5 px-1.5 pb-2" data-testid="channel-list">
            {list.map((c) => {
              const active = c.id === selected?.id;
              const isUnread = unread.data?.has(c.id) && !active;
              return (
                <li key={c.id}>
                  <Link
                    href={href(c.id)}
                    scroll={false}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-2 rounded-xl px-2.5 text-[13.5px] transition hover:bg-white/[0.05]",
                      active
                        ? "bg-accent/10 text-fg"
                        : isUnread
                          ? "font-semibold text-fg"
                          : "text-fg/75",
                    )}
                    data-testid="channel-link"
                    data-unread={!!isUnread}
                  >
                    <ChannelIcon kind={c.kind} className="text-muted" />
                    <span className="truncate">{c.name}</span>
                    {isUnread ? (
                      <span
                        className="ml-auto size-2 shrink-0 rounded-full bg-accent"
                        aria-label="Sin leer"
                      />
                    ) : null}
                  </Link>
                </li>
              );
            })}
            {!list.length ? (
              <li className="px-2.5 py-3 text-[12px] text-muted">
                Aún no hay canales.
              </li>
            ) : null}
          </ul>
        )}
      </aside>
      <section className={cn("min-w-0 flex-1", !param && "hidden md:block")}>
        {selected ? (
          <ChannelChat
            key={selected.id}
            channel={selected}
            state={state}
            onEdit={manage ? () => setEditing(selected) : undefined}
          />
        ) : channels.isPending ? null : (
          <div className="grid h-full place-items-center p-6">
            <EmptyState
              icon={<ChannelIcon kind="chat" />}
              title="Sin canales"
              description={
                manage
                  ? "Crea el primer canal con el botón +."
                  : "Los administradores todavía no han creado canales."
              }
            />
          </div>
        )}
      </section>
      {editing ? (
        <ChannelDialog
          communityId={community.id}
          channel={editing === "new" ? undefined : editing}
          position={list.length}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}

function ChannelDialog({
  communityId,
  channel,
  position,
  onClose,
}: {
  communityId: string;
  channel?: Channel;
  position: number;
  onClose: () => void;
}) {
  const { save } = useChannelActions(communityId);
  const [name, setName] = useState(channel?.name ?? "");
  const [kind, setKind] = useState<Channel["kind"]>(channel?.kind ?? "chat");
  const [topic, setTopic] = useState(channel?.topic ?? "");
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9ñáéíóúü-]/g, "")
    .slice(0, 32);
  const valid = clean.length >= 2;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        title={channel ? "Editar canal" : "Nuevo canal"}
        className="max-w-md"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!valid) return;
            save.mutate(
              {
                id: channel?.id,
                name: clean,
                kind,
                topic: topic.trim(),
                position,
              },
              {
                onSuccess: () => {
                  toast.success(channel ? "Canal actualizado" : "Canal creado");
                  onClose();
                },
                onError: (err) => toast.error(socialErrorMessage(err)),
              },
            );
          }}
          data-testid="channel-form"
        >
          <Field
            label="Nombre"
            hint={
              clean && clean !== name ? `Se guardará como #${clean}` : undefined
            }
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={32}
              placeholder="ej. dudas-de-backtesting"
              data-testid="channel-name"
            />
          </Field>
          <Field label="Tipo">
            <Select
              value={kind}
              onChange={(e) => setKind(e.target.value as Channel["kind"])}
            >
              {CHANNEL_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}: {k.hint}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tema (opcional)">
            <Input
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              maxLength={200}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!valid || save.isPending}
              data-testid="channel-save"
            >
              {save.isPending ? <Loader2 className="animate-spin" /> : null}
              Guardar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Flattened, oldest-first messages plus their reactions and reply targets. */
function useThread(pages: ChannelPage[] | undefined) {
  return useMemo(() => {
    const seen = new Set<string>();
    const list: ChannelMessage[] = [];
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

function ChannelChat({
  channel,
  state,
  onEdit,
}: {
  channel: Channel;
  state: CommunityState;
  onEdit?: () => void;
}) {
  const { userId } = useSocial();
  const qc = useQueryClient();
  const href = useHref();
  const { community, me, myRole } = state;
  const isMember = me?.status === "active";
  const [now] = useState(Date.now);
  const msgs = useChannelMessages(channel.id, isMember);
  const live = useChannelLive(channel.id, userId, isMember);
  const { remove, pin, react } = useChannelMessageActions(channel.id, userId);
  const { remove: removeChannel } = useChannelActions(community.id);
  const { list, reactions, replies } = useThread(msgs.data?.pages);
  const moderate = can(me, myRole, "moderate");
  const canPin = can(me, myRole, "pin_messages");
  const canPost =
    channel.kind !== "announcements" || can(me, myRole, "post_announcements");
  const timedOut = !!me?.muted_until && Date.parse(me.muted_until) > now;
  const lockReason = timedOut
    ? `Un moderador te ha silenciado hasta el ${new Date(me!.muted_until!).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}.`
    : !canPost
      ? "Solo el equipo de la comunidad publica en este canal."
      : null;

  const senderIds = useMemo(
    () => [
      ...new Set(
        [...list, ...Object.values(replies)]
          .map((m) => m.sender_id)
          .concat(live.typingIds)
          .filter((x): x is string => !!x),
      ),
    ],
    [list, replies, live.typingIds],
  );
  const profiles = useProfiles(senderIds);
  const people = profiles.data;
  const nameOf = (id: string | null) =>
    id === userId
      ? "Tú"
      : ((id && people?.get(id)?.display_name) ?? "Antiguo miembro");

  const [replyTo, setReplyTo] = useState<ChannelMessage | null>(null);
  const [showPins, setShowPins] = useState(false);
  const [deleting, setDeleting] = useState<ChannelMessage | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pinned = usePinnedMessages(channel.id, isMember && showPins);

  // mark read while open and visible
  const newest = list[list.length - 1];
  const newestOther = [...list]
    .reverse()
    .find((m) => m.sender_id !== userId && !m.pending)?.created_at;
  useEffect(() => {
    if (!isMember || !newestOther) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(t);
      t = setTimeout(() => {
        void markChannelRead(channel.id).then(() => {
          void qc.invalidateQueries({ queryKey: comKeys.unread(community.id) });
          void qc.invalidateQueries({ queryKey: comKeys.mine });
        });
      }, 600);
    };
    run();
    document.addEventListener("visibilitychange", run);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", run);
    };
  }, [isMember, newestOther, channel.id, community.id, qc]);

  /* scrolling (same behaviour as Messenger) */
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prevFirst = useRef<string | null>(null);
  const prevHeight = useRef(0);
  const firstId = list[0]?.id ?? null;
  const lastId = newest?.id ?? null;
  const lastIsMine = newest?.sender_id === userId;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (
      prevFirst.current &&
      firstId !== prevFirst.current &&
      !atBottom.current
    ) {
      el.scrollTop += el.scrollHeight - prevHeight.current;
    } else if (atBottom.current || lastIsMine) {
      el.scrollTop = el.scrollHeight;
      atBottom.current = true;
    }
    prevFirst.current = firstId;
    prevHeight.current = el.scrollHeight;
  }, [firstId, lastId, lastIsMine]);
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
  }, [isMember]);

  function jumpTo(id: string) {
    setShowPins(false);
    requestAnimationFrame(() => {
      const el = document.getElementById(`cmsg-${id}`);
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
  const typingNames = live.typingIds
    .map((id) => people?.get(id)?.display_name)
    .filter(Boolean) as string[];
  const typingText = !typingNames.length
    ? null
    : typingNames.length === 1
      ? `${typingNames[0]} está escribiendo…`
      : "Varias personas están escribiendo…";

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="channel-chat">
      <header className="flex items-center gap-2 border-b border-white/6 px-2.5 py-2">
        <Link
          href={href(null)}
          scroll={false}
          aria-label="Volver a los canales"
          className="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-white/[0.06] hover:text-fg md:hidden"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <ChannelIcon kind={channel.kind} className="text-muted" />
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-[14px] font-semibold"
            data-testid="channel-title"
          >
            {channel.name}
          </p>
          <p
            className={cn(
              "truncate text-[11.5px]",
              typingText ? "text-accent" : "text-muted",
            )}
            aria-live="polite"
          >
            {typingText ??
              (channel.topic ||
                CHANNEL_KINDS.find((k) => k.value === channel.kind)?.hint)}
          </p>
        </div>
        {isMember ? (
          <Button
            size="icon"
            variant="ghost"
            aria-label="Mensajes fijados"
            aria-pressed={showPins}
            onClick={() => setShowPins((v) => !v)}
            data-testid="channel-pins"
          >
            <Pin />
          </Button>
        ) : null}
        <Menu
          testId="channel-menu"
          items={[
            {
              label: "Editar canal",
              icon: <Pencil />,
              hidden: !onEdit,
              onSelect: onEdit,
              testId: "channel-edit",
            },
            {
              label: "Eliminar canal",
              icon: <Trash2 />,
              danger: true,
              hidden: !onEdit,
              onSelect: () => setConfirmDelete(true),
              testId: "channel-delete",
            },
          ]}
        />
      </header>

      {isMember && live.state === "offline" ? (
        <p
          className="flex items-center justify-center gap-2 bg-orange/10 px-3 py-1.5 text-[12px] text-orange"
          role="status"
          data-testid="channel-offline"
        >
          <WifiOff className="size-3.5" /> Sin conexión en tiempo real.
          Reconectando…
        </p>
      ) : null}

      {!isMember ? (
        <div className="grid flex-1 place-items-center p-6">
          <EmptyState
            icon={<Lock />}
            title="Únete para leer los canales"
            description="Las conversaciones de los canales solo las ven los miembros. Las publicaciones y los eventos sí son visibles."
            action={<JoinButton community={community} status={me?.status} />}
          />
        </div>
      ) : showPins ? (
        <div
          className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-3"
          data-testid="pinned-list"
        >
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[12px] font-semibold text-muted">
              Mensajes fijados
            </p>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Cerrar fijados"
              onClick={() => setShowPins(false)}
            >
              <X />
            </Button>
          </div>
          {pinned.isPending ? (
            <Skeleton className="h-20" />
          ) : pinned.isError ? (
            <ErrorState
              message={socialErrorMessage(pinned.error)}
              onRetry={() => void pinned.refetch()}
            />
          ) : !pinned.data.length ? (
            <p className="py-8 text-center text-[12.5px] text-muted">
              No hay mensajes fijados.{canPin ? " Fija uno desde su menú." : ""}
            </p>
          ) : (
            <ul className="space-y-1">
              {pinned.data.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => jumpTo(m.id)}
                    className="w-full rounded-xl px-3 py-2 text-left hover:bg-white/[0.05]"
                  >
                    <span className="block text-[11px] text-muted">
                      {nameOf(m.sender_id)}
                    </span>
                    <span className="line-clamp-2 text-[13px]">
                      {m.deleted_at
                        ? "Mensaje eliminado"
                        : m.body ||
                          (m.kind === "image" ? "📷 Foto" : "📎 Archivo")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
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
          data-testid="channel-messages"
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
                    {channel.kind === "announcements"
                      ? "Aquí aparecerán los anuncios de la comunidad."
                      : "Aún no hay mensajes. Rompe el hielo: preséntate o comparte una duda."}
                  </p>
                ) : null}
                {list.map((m, i) => {
                  const prev = list[i - 1];
                  const newDay =
                    !prev || day(prev.created_at) !== day(m.created_at);
                  const showSender =
                    m.sender_id !== userId &&
                    (newDay || !prev || prev.sender_id !== m.sender_id);
                  const rx = reactions[m.id] ?? [];
                  const mineEmoji =
                    rx.find((r) => r.user_id === userId)?.emoji ?? null;
                  return (
                    <div
                      key={m.id}
                      id={`cmsg-${m.id}`}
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
                        sender={m.sender_id ? people?.get(m.sender_id) : null}
                        showSender={showSender}
                        replyTo={m.reply_to ? replies[m.reply_to] : undefined}
                        replyAuthor={
                          m.reply_to
                            ? nameOf(replies[m.reply_to]?.sender_id ?? null)
                            : undefined
                        }
                        reactions={rx}
                        myEmoji={mineEmoji}
                        canDelete={
                          !m.pending && (m.sender_id === userId || moderate)
                        }
                        pinned={m.pinned}
                        onPin={
                          canPin && !m.pending && !m.deleted_at
                            ? () =>
                                pin.mutate(
                                  { m, pin: !m.pinned },
                                  {
                                    onSuccess: () =>
                                      toast.success(
                                        m.pinned
                                          ? "Mensaje desfijado"
                                          : "Mensaje fijado",
                                      ),
                                    onError: fail,
                                  },
                                )
                            : undefined
                        }
                        onReply={() => setReplyTo(m)}
                        onReact={(emoji) =>
                          react.mutate(
                            { m, emoji, mine: mineEmoji },
                            { onError: fail },
                          )
                        }
                        onDelete={() => setDeleting(m)}
                        onReport={() => setReport(m.id)}
                      />
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}

      {isMember && lockReason ? (
        <p
          className="border-t border-white/6 px-3 py-2 text-center text-[12px] text-muted"
          data-testid="channel-locked"
        >
          {lockReason}
        </p>
      ) : null}
      {isMember ? (
        <ChatComposer
          voiceNotes={false}
          onSend={(out) => sendChannelMessage(qc, userId, channel, out)}
          disabled={!!lockReason}
          disabledText="Solo lectura"
          replyTo={replyTo}
          replyAuthor={replyTo ? nameOf(replyTo.sender_id) : undefined}
          onCancelReply={() => setReplyTo(null)}
          onTyping={live.sendTyping}
          onSent={() => {
            atBottom.current = true;
          }}
        />
      ) : null}

      {report ? (
        <ReportDialog
          open
          onOpenChange={(v) => !v && setReport(null)}
          target="channel_message"
          id={report}
          communityId={community.id}
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="¿Eliminar este mensaje?"
        description="Se eliminará para todos los miembros del canal."
        confirmLabel="Eliminar"
        danger
        onConfirm={() => deleting && remove.mutate(deleting, { onError: fail })}
      />
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={`¿Eliminar #${channel.name}?`}
        description="Se borrarán el canal y todos sus mensajes. No se puede deshacer."
        confirmLabel="Eliminar canal"
        danger
        onConfirm={() =>
          removeChannel.mutate(channel.id, {
            onSuccess: () => toast.success("Canal eliminado"),
            onError: fail,
          })
        }
      />
    </div>
  );
}
