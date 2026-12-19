"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Clock,
  Flag,
  Link2,
  LogOut,
  SearchX,
  ShieldAlert,
} from "lucide-react";
import { Menu } from "@/components/ui/menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import {
  type CommunityState,
  useCommunity,
  useCommunityActions,
} from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import { compact } from "@/lib/social/format";
import { topicLabel } from "@/lib/social/topics";
import { cn } from "@/lib/utils";
import { Composer } from "../feed/composer";
import { PostList } from "../feed/post-list";
import { ReportDialog } from "../report-dialog";
import { ChannelsTab } from "./channels-tab";
import { CommunityCover, RoleBadge, VisibilityBadge } from "./community-bits";
import { JoinButton } from "./communities-view";
import { EventsTab } from "./events-tab";
import { InfoTab, RulesCard } from "./info-tab";
import { MembersTab } from "./members-tab";

const TABS = [
  { value: "channels", label: "Canales" },
  { value: "posts", label: "Publicaciones" },
  { value: "events", label: "Eventos" },
  { value: "members", label: "Miembros" },
  { value: "info", label: "Info" },
] as const;
type Tab = (typeof TABS)[number]["value"];

function Back() {
  return (
    <Link
      href="/app/social/communities"
      className="inline-flex items-center gap-1.5 text-[12.5px] text-muted hover:text-fg"
    >
      <ArrowLeft className="size-3.5" /> Comunidades
    </Link>
  );
}

export function CommunityView({ slug }: { slug: string }) {
  const { userId } = useSocial();
  const q = useCommunity(slug, userId);
  if (q.isPending)
    return (
      <div className="space-y-4">
        <Skeleton className="h-44 rounded-3xl" />
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  if (!q.data)
    return (
      <div className="space-y-3">
        <Back />
        <div className="glass">
          <EmptyState
            icon={<SearchX />}
            title="Comunidad no encontrada"
            description="Puede que la dirección esté mal escrita o que la comunidad se haya eliminado."
          />
        </div>
      </div>
    );
  return <Community state={q.data} />;
}

function Community({ state }: { state: CommunityState }) {
  const { userId } = useSocial();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { community, me } = state;
  const actions = useCommunityActions(community);
  const [report, setReport] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [now] = useState(Date.now);

  const isMember = me?.status === "active";
  const banned = me?.status === "banned";
  const canSee = !banned && (community.visibility === "public" || isMember);
  const requested = (params.get("tab") ?? "") as Tab;
  const tab: Tab = TABS.some((t) => t.value === requested)
    ? requested
    : "channels";
  const setTab = (t: Tab) => {
    const sp = new URLSearchParams();
    sp.set("tab", t);
    router.replace(`${pathname}?${sp}`, { scroll: false });
  };
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));
  const timedOut = !!me?.muted_until && Date.parse(me.muted_until) > now;
  // the channels tab keeps the header short so the chat fits on screen
  const chatTab = canSee && tab === "channels";
  // on phones an open channel takes the whole page, like a Messenger chat
  const focus = chatTab && !!params.get("channel");

  return (
    <div className="space-y-4" data-testid="community-view">
      <div className={cn(focus && "hidden md:block")}>
        <Back />
      </div>
      <header
        className={cn(
          "glass overflow-hidden !rounded-3xl p-0",
          focus && "hidden md:block",
        )}
      >
        {chatTab ? null : (
          <CommunityCover
            community={community}
            className="h-28 sm:h-36"
            initial={false}
          />
        )}
        <div
          className={cn(
            "flex flex-wrap items-end gap-3",
            chatTab ? "px-4 py-3" : "p-4",
          )}
        >
          <CommunityCover
            community={community}
            className={cn(
              "shrink-0 rounded-2xl",
              chatTab
                ? "size-11"
                : "-mt-12 size-16 border-2 border-bg shadow-lg sm:size-20",
            )}
          />
          <div className="min-w-0 flex-1">
            <h1
              className="flex items-center gap-2 font-display text-xl font-semibold tracking-tight"
              data-testid="community-name"
            >
              <span className="truncate">{community.name}</span>
              {me && isMember ? <RoleBadge role={me.role} /> : null}
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
              <VisibilityBadge visibility={community.visibility} />
              <span>{topicLabel(community.category)}</span>
              <span data-testid="community-members-count">
                {compact(community.member_count)}{" "}
                {community.member_count === 1 ? "miembro" : "miembros"}
              </span>
              {timedOut ? (
                <span className="inline-flex items-center gap-1 text-orange">
                  <Clock className="size-3" /> Silenciado por un moderador
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {!isMember ? (
              <JoinButton community={community} status={me?.status} />
            ) : null}
            <Menu
              testId="community-menu"
              items={[
                {
                  label: "Silenciar avisos de la comunidad",
                  icon: <BellOff />,
                  hidden: !isMember || !me?.notify,
                  onSelect: () =>
                    actions.setNotify.mutate(
                      { userId, notify: false },
                      {
                        onSuccess: () => toast.success("Avisos silenciados"),
                        onError: fail,
                      },
                    ),
                  testId: "community-mute",
                },
                {
                  label: "Activar avisos de la comunidad",
                  icon: <Bell />,
                  hidden: !isMember || !!me?.notify,
                  onSelect: () =>
                    actions.setNotify.mutate(
                      { userId, notify: true },
                      {
                        onSuccess: () => toast.success("Avisos activados"),
                        onError: fail,
                      },
                    ),
                },
                {
                  label: "Copiar enlace",
                  icon: <Link2 />,
                  onSelect: () =>
                    void navigator.clipboard
                      ?.writeText(
                        `${location.origin}/app/social/communities/${community.slug}`,
                      )
                      .then(() => toast.success("Enlace copiado"))
                      .catch(() => toast.error("No se pudo copiar")),
                },
                {
                  label:
                    me?.status === "pending"
                      ? "Cancelar solicitud"
                      : "Salir de la comunidad",
                  icon: <LogOut />,
                  danger: true,
                  hidden: !(isMember || me?.status === "pending"),
                  onSelect: () => setLeaving(true),
                  testId: "community-leave",
                },
                {
                  label: "Denunciar comunidad",
                  icon: <Flag />,
                  danger: true,
                  hidden: me?.role === "owner",
                  onSelect: () => setReport(true),
                },
              ]}
            />
          </div>
        </div>
      </header>

      {banned ? (
        <div className="glass">
          <EmptyState
            icon={<Ban />}
            title="No puedes acceder a esta comunidad"
            description="El equipo de moderación te ha vetado. Si crees que es un error, contacta con su equipo desde fuera de la comunidad."
          />
        </div>
      ) : !canSee ? (
        <div
          className="grid gap-4 lg:grid-cols-2"
          data-testid="community-private"
        >
          <div className="glass">
            <EmptyState
              icon={<ShieldAlert />}
              title={
                me?.status === "pending"
                  ? "Solicitud enviada"
                  : "Comunidad privada"
              }
              description={
                me?.status === "pending"
                  ? "Un moderador revisará tu solicitud. Te avisaremos cuando la acepten."
                  : community.description ||
                    "Solo los miembros ven su contenido. Pide acceso para entrar."
              }
              action={
                me?.status === "pending" ? undefined : (
                  <JoinButton community={community} status={me?.status} />
                )
              }
            />
          </div>
          <RulesCard rules={community.rules} />
        </div>
      ) : (
        <>
          <div
            className={cn(
              "scrollbar-none -mx-1 overflow-x-auto px-1",
              focus && "hidden md:block",
            )}
          >
            <Segmented
              value={tab}
              onChange={setTab}
              options={[...TABS]}
              className="min-w-max"
            />
          </div>
          {tab === "channels" ? (
            <ChannelsTab state={state} />
          ) : tab === "posts" ? (
            <div
              className="mx-auto max-w-2xl space-y-4"
              data-testid="community-posts"
            >
              {isMember && !timedOut ? (
                <Composer communityId={community.id} collapsible />
              ) : null}
              <PostList
                feed={{ type: "community", id: community.id }}
                empty={
                  <div className="glass">
                    <EmptyState
                      title="Aún no hay publicaciones"
                      description={
                        isMember
                          ? "Comparte una guía, una duda o un recurso con la comunidad."
                          : "Únete para publicar guías, dudas y recursos."
                      }
                    />
                  </div>
                }
              />
            </div>
          ) : tab === "events" ? (
            <EventsTab state={state} />
          ) : tab === "members" ? (
            <MembersTab state={state} />
          ) : (
            <InfoTab state={state} />
          )}
        </>
      )}

      {report ? (
        <ReportDialog
          open
          onOpenChange={setReport}
          target="community"
          id={community.id}
        />
      ) : null}
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={
          me?.status === "pending"
            ? "¿Cancelar la solicitud?"
            : `¿Salir de ${community.name}?`
        }
        description={
          me?.role === "owner"
            ? "Eres el propietario: la propiedad pasará a quien tenga el rol más alto (y, a igualdad, más antigüedad). Si no queda nadie, la comunidad se eliminará."
            : community.visibility === "private"
              ? "Para volver tendrás que pedir acceso otra vez."
              : "Podrás volver a unirte cuando quieras."
        }
        confirmLabel={me?.status === "pending" ? "Cancelar solicitud" : "Salir"}
        danger
        onConfirm={() =>
          actions.leave.mutate(userId, {
            onSuccess: () => {
              toast.success(
                me?.status === "pending"
                  ? "Solicitud cancelada"
                  : "Has salido de la comunidad",
              );
              if (community.visibility === "private")
                router.push("/app/social/communities");
            },
            onError: fail,
          })
        }
      />
    </div>
  );
}
