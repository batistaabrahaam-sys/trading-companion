"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Award,
  Bell,
  CheckCheck,
  Check,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { Menu } from "@/components/ui/menu";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { timeAgo } from "@/lib/social/format";
import {
  type NotificationRow,
  notificationHref,
  notificationText,
  useDeleteNotification,
  useMarkRead,
  useNotifications,
} from "@/lib/social/notifications";
import { useAnswerRequest, useFollowRequests } from "@/lib/social/people";
import { useSocialBadges } from "@/lib/social/badges";
import { cn } from "@/lib/utils";
import { Avatar } from "./avatar";

function FollowRequests() {
  const { userId } = useSocial();
  const q = useFollowRequests(userId);
  const answer = useAnswerRequest(userId);
  const rows = (q.data ?? []).filter((r) => r.person);
  if (!rows.length) return null;
  return (
    <section
      className="glass !rounded-2xl p-4"
      aria-label="Solicitudes de seguimiento"
      data-testid="follow-requests"
    >
      <h2 className="mb-2 text-[13px] font-semibold">
        Solicitudes de seguimiento · {rows.length}
      </h2>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.follower_id} className="flex items-center gap-3 py-1">
            <Avatar profile={r.person} size={38} link />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">
                {r.person!.display_name}
              </span>
              <span className="block truncate text-[11px] text-muted">
                @{r.person!.username}
              </span>
            </span>
            <Button
              size="sm"
              variant="primary"
              disabled={answer.isPending}
              data-testid="request-accept"
              onClick={() =>
                answer.mutate(
                  { id: r.follower_id, accept: true },
                  { onError: (e) => toast.error(socialErrorMessage(e)) },
                )
              }
            >
              <Check /> Aceptar
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Rechazar"
              disabled={answer.isPending}
              onClick={() =>
                answer.mutate(
                  { id: r.follower_id, accept: false },
                  { onError: (e) => toast.error(socialErrorMessage(e)) },
                )
              }
            >
              <X />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Row({
  n,
  onOpen,
}: {
  n: NotificationRow;
  onOpen: (n: NotificationRow) => void;
}) {
  const del = useDeleteNotification();
  const unread = !n.read_at;
  const system = !n.actor;
  return (
    <li
      className={cn(
        "group relative flex items-start gap-3 rounded-xl px-2.5 py-2.5 transition hover:bg-white/[0.04]",
        unread && "bg-accent/[0.05]",
      )}
      data-testid="notification"
      data-unread={unread}
    >
      <button
        type="button"
        className="absolute inset-0 rounded-xl"
        aria-label="Abrir notificación"
        onClick={() => onOpen(n)}
      />
      {system ? (
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent/12 text-accent">
          {n.type === "badge" ? (
            <Award className="size-5" />
          ) : (
            <ShieldAlert className="size-5" />
          )}
        </span>
      ) : (
        <Avatar profile={n.actor} size={40} />
      )}
      <p className="min-w-0 flex-1 text-[13px] leading-snug">
        {n.actor ? (
          <b className="font-semibold">{n.actor.display_name} </b>
        ) : null}
        <span className="text-fg/85">{notificationText(n.type)}</span>
        {n.entity?.title || n.entity?.label ? (
          <span className="text-fg/85">
            : «{n.entity.title || n.entity.label}»
          </span>
        ) : null}
        <span className="mt-0.5 block text-[11px] text-muted">
          {timeAgo(n.created_at)}
        </span>
      </p>
      {unread ? (
        <span
          className="mt-2 size-2 shrink-0 rounded-full bg-accent"
          aria-label="Sin leer"
        />
      ) : null}
      <Menu
        className="relative z-10"
        items={[
          {
            label: "Eliminar notificación",
            icon: <Trash2 />,
            danger: true,
            onSelect: () =>
              del.mutate(n.id, {
                onError: (e) => toast.error(socialErrorMessage(e)),
              }),
          },
        ]}
      />
    </li>
  );
}

export function NotificationsView() {
  const [tab, setTab] = useState<"all" | "unread">("all");
  const q = useNotifications(tab === "unread");
  const mark = useMarkRead();
  const router = useRouter();
  const unreadCount = useSocialBadges((s) => s.notifications);
  const rows = q.data?.pages.flat() ?? [];

  function open(n: NotificationRow) {
    if (!n.read_at) mark.mutate([n.id]);
    const href = notificationHref(n, n.actor);
    if (href) router.push(href);
  }

  return (
    <div className="space-y-4" data-testid="notifications-view">
      <FollowRequests />
      <div className="flex items-center gap-2">
        <Segmented
          value={tab}
          onChange={setTab}
          className="flex-1"
          options={[
            { value: "all", label: "Todas" },
            {
              value: "unread",
              label: unreadCount ? `Sin leer · ${unreadCount}` : "Sin leer",
            },
          ]}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={!unreadCount || mark.isPending}
          data-testid="mark-all-read"
          onClick={() =>
            mark.mutate("all", {
              onSuccess: () => toast.success("Todo marcado como leído"),
              onError: (e) => toast.error(socialErrorMessage(e)),
            })
          }
        >
          <CheckCheck /> Marcar todo leído
        </Button>
      </div>
      <section className="glass !rounded-2xl p-2">
        {q.isPending ? (
          <div className="space-y-2 p-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : q.isError ? (
          <ErrorState
            message={socialErrorMessage(q.error)}
            onRetry={() => void q.refetch()}
          />
        ) : !rows.length ? (
          <EmptyState
            icon={<Bell />}
            title={tab === "unread" ? "Estás al día" : "Sin notificaciones"}
            description="Aquí verás seguidores, me gusta, comentarios, mensajes, invitaciones y actividad de tus comunidades y retos."
          />
        ) : (
          <ul className="space-y-0.5">
            {rows.map((n) => (
              <Row key={n.id} n={n} onOpen={open} />
            ))}
          </ul>
        )}
        {q.hasNextPage ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-1 w-full"
            disabled={q.isFetchingNextPage}
            onClick={() => void q.fetchNextPage()}
          >
            {q.isFetchingNextPage ? "Cargando…" : "Cargar más"}
          </Button>
        ) : null}
      </section>
    </div>
  );
}
