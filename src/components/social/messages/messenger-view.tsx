"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BellOff,
  MessageCirclePlus,
  MessagesSquare,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { timeAgo } from "@/lib/social/format";
import { type InboxRow, convTitle, useInbox } from "@/lib/social/messages";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { ChatPane, GroupAvatar } from "./chat-pane";
import { NewChatDialog } from "./new-chat-dialog";

function Row({ r, active }: { r: InboxRow; active: boolean }) {
  const { userId } = useSocial();
  const muted =
    !!r.muted_until && new Date(r.muted_until) > new Date(r.last_message_at);
  const title = convTitle(r, r.other);
  return (
    <li>
      <Link
        href={`/app/social/messages/${r.conversation_id}`}
        aria-current={active ? "page" : undefined}
        data-testid="inbox-row"
        data-unread={r.unread}
        className={cn(
          "flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition hover:bg-white/[0.05]",
          active && "bg-accent/10",
        )}
      >
        {r.kind === "group" ? (
          <GroupAvatar />
        ) : (
          <Avatar profile={r.other} size={44} />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                "truncate text-[13.5px]",
                r.unread ? "font-semibold" : "font-medium",
              )}
            >
              {title}
            </span>
            {muted ? (
              <BellOff
                className="size-3 shrink-0 text-muted"
                aria-label="Silenciado"
              />
            ) : null}
            <span className="ml-auto shrink-0 text-[11px] text-muted">
              {timeAgo(r.last_message_at)}
            </span>
          </span>
          <span
            className={cn(
              "mt-0.5 flex items-center gap-2 text-[12px]",
              r.unread ? "text-fg/90" : "text-muted",
            )}
          >
            <span className="truncate">
              {r.last_sender_id === userId ? "Tú: " : ""}
              {r.last_message_preview ||
                (r.kind === "group" ? `${r.member_count} miembros` : "")}
            </span>
            {r.unread ? (
              <span
                className="ml-auto size-2 shrink-0 rounded-full bg-accent"
                aria-label="Sin leer"
              />
            ) : null}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Inbox({ selected }: { selected?: string }) {
  const [tab, setTab] = useState<"chats" | "requests">("chats");
  const [q, setQ] = useState("");
  const [compose, setCompose] = useState(false);
  const chats = useInbox(false);
  const requests = useInbox(true);
  const list = tab === "chats" ? chats : requests;
  const reqCount = requests.data?.pages.flat().length ?? 0;
  const term = q.trim().toLowerCase();
  const rows = (list.data?.pages.flat() ?? []).filter(
    (r) =>
      !term ||
      convTitle(r, r.other).toLowerCase().includes(term) ||
      r.other?.username.includes(term),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2.5 p-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar chats"
              aria-label="Buscar chats"
              className="h-9 pl-9"
            />
          </div>
          <Button
            size="icon"
            variant="primary"
            aria-label="Nuevo chat"
            onClick={() => setCompose(true)}
            data-testid="new-chat"
          >
            <MessageCirclePlus />
          </Button>
        </div>
        <Segmented
          value={tab}
          onChange={setTab}
          size="sm"
          className="w-full"
          options={[
            { value: "chats", label: "Chats" },
            {
              value: "requests",
              label: reqCount ? `Solicitudes · ${reqCount}` : "Solicitudes",
            },
          ]}
        />
      </div>
      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
        {list.isPending ? (
          <div className="space-y-2 p-1.5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : list.isError ? (
          <ErrorState
            message={socialErrorMessage(list.error)}
            onRetry={() => void list.refetch()}
          />
        ) : !rows.length ? (
          <EmptyState
            compact
            icon={<MessagesSquare />}
            title={
              term
                ? "Ningún chat coincide"
                : tab === "chats"
                  ? "Aún no tienes chats"
                  : "No tienes solicitudes"
            }
            description={
              tab === "requests"
                ? "Cuando alguien que no sigues te escriba, su mensaje esperará aquí hasta que decidas."
                : term
                  ? undefined
                  : "Escribe a alguien desde su perfil o crea un grupo con tus seguidores."
            }
          />
        ) : (
          <ul className="space-y-0.5" data-testid="inbox">
            {rows.map((r) => (
              <Row
                key={r.conversation_id}
                r={r}
                active={r.conversation_id === selected}
              />
            ))}
          </ul>
        )}
        {list.hasNextPage ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 w-full"
            onClick={() => void list.fetchNextPage()}
            disabled={list.isFetchingNextPage}
          >
            Cargar más
          </Button>
        ) : null}
      </div>
      <NewChatDialog open={compose} onOpenChange={setCompose} />
    </div>
  );
}

/** Messenger: inbox on the left, the open chat on the right (one at a time on phones). */
export function MessengerView({ id }: { id?: string }) {
  return (
    <div
      className="glass no-lift flex h-[calc(100dvh-15.5rem)] min-h-[440px] overflow-hidden !rounded-3xl p-0 lg:h-[calc(100dvh-8.5rem)]"
      data-testid="messenger"
    >
      <aside
        className={cn(
          "w-full shrink-0 border-white/6 md:w-[320px] md:border-r",
          id && "hidden md:block",
        )}
      >
        <Inbox selected={id} />
      </aside>
      <section className={cn("min-w-0 flex-1", !id && "hidden md:block")}>
        {id ? (
          <ChatPane key={id} id={id} />
        ) : (
          <div className="grid h-full place-items-center p-6">
            <EmptyState
              icon={<MessagesSquare />}
              title="Elige un chat"
              description="Tus conversaciones son privadas. Nunca compartas contraseñas, códigos ni datos de tu bróker por mensaje."
            />
          </div>
        )}
      </section>
    </div>
  );
}
