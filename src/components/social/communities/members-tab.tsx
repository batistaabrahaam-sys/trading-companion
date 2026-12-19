"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  Ban,
  Clock,
  Crown,
  Loader2,
  ShieldCheck,
  ShieldMinus,
  Tag,
  UserMinus,
  UsersRound,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import {
  type CommunityMember,
  type CommunityState,
  can,
  rank,
  useCommunityActions,
  useCommunityMembers,
  useCommunityRoles,
} from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import { Avatar, NameLine } from "../avatar";
import { RoleBadge } from "./community-bits";

type Confirm = { kind: "kick" | "ban" | "transfer"; m: CommunityMember } | null;

export function MembersTab({ state }: { state: CommunityState }) {
  const { userId } = useSocial();
  const { community, me, myRole } = state;
  const moderate = can(me, myRole, "moderate");
  const isAdmin =
    me?.status === "active" && (me.role === "owner" || me.role === "admin");
  const [tab, setTab] = useState<"active" | "pending" | "banned">("active");
  const status = moderate ? tab : "active";
  const list = useCommunityMembers(community.id, status);
  const pendingCount = useCommunityMembers(community.id, "pending", moderate);
  const roles = useCommunityRoles(community.id);
  const a = useCommunityActions(community);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [now] = useState(Date.now);
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));
  const done = (msg: string) => ({
    onSuccess: () => toast.success(msg),
    onError: fail,
  });

  const rows = list.data?.pages.flat() ?? [];
  const pending = pendingCount.data?.pages.flat().length ?? 0;
  const roleById = new Map((roles.data ?? []).map((r) => [r.id, r]));

  function itemsFor(m: CommunityMember): MenuItem[] {
    if (m.user_id === userId || !me) return [];
    const over = moderate && rank(me.role) > rank(m.role);
    const muted = !!m.muted_until && Date.parse(m.muted_until) > now;
    const timeout = (minutes: number, label: string) => ({
      label,
      icon: <Clock />,
      hidden: !over || muted,
      onSelect: () =>
        a.timeout.mutate(
          { user: m.user_id, minutes },
          done("Miembro silenciado"),
        ),
      testId: minutes === 60 ? "member-timeout" : undefined,
    });
    return [
      {
        label: "Nombrar admin",
        icon: <ShieldCheck />,
        hidden: me.role !== "owner" || m.role === "admin",
        onSelect: () =>
          a.setRole.mutate(
            { user: m.user_id, role: "admin" },
            done("Ahora es admin"),
          ),
      },
      {
        label: "Nombrar moderador",
        icon: <ShieldCheck />,
        hidden:
          !isAdmin || m.role === "moderator" || rank(me.role) <= rank(m.role),
        onSelect: () =>
          a.setRole.mutate(
            { user: m.user_id, role: "moderator" },
            done("Ahora es moderador"),
          ),
        testId: "member-make-mod",
      },
      {
        label: "Quitar rol",
        icon: <ShieldMinus />,
        hidden:
          !isAdmin || m.role === "member" || rank(me.role) <= rank(m.role),
        onSelect: () =>
          a.setRole.mutate(
            { user: m.user_id, role: "member" },
            done("Rol retirado"),
          ),
      },
      ...(isAdmin
        ? (roles.data ?? [])
            .filter((r) => r.id !== m.custom_role_id)
            .map((r) => ({
              label: `Asignar «${r.name}»`,
              icon: <Tag />,
              onSelect: () =>
                a.setCustomRole.mutate(
                  { user: m.user_id, role: r.id },
                  done(`Rol «${r.name}» asignado`),
                ),
            }))
        : []),
      {
        label: "Quitar rol personalizado",
        icon: <Tag />,
        hidden: !isAdmin || !m.custom_role_id,
        onSelect: () =>
          a.setCustomRole.mutate(
            { user: m.user_id, role: null },
            done("Rol personalizado retirado"),
          ),
      },
      {
        label: "Transferir propiedad",
        icon: <Crown />,
        hidden: me.role !== "owner" || m.role !== "admin",
        onSelect: () => setConfirm({ kind: "transfer", m }),
      },
      timeout(10, "Silenciar 10 minutos"),
      timeout(60, "Silenciar 1 hora"),
      timeout(60 * 24, "Silenciar 24 horas"),
      {
        label: "Quitar silencio",
        icon: <Volume2 />,
        hidden: !over || !muted,
        onSelect: () =>
          a.timeout.mutate(
            { user: m.user_id, minutes: 0 },
            done("Silencio retirado"),
          ),
      },
      {
        label: "Expulsar",
        icon: <UserMinus />,
        danger: true,
        hidden: !over,
        onSelect: () => setConfirm({ kind: "kick", m }),
        testId: "member-kick",
      },
      {
        label: "Vetar",
        icon: <Ban />,
        danger: true,
        hidden: !over,
        onSelect: () => setConfirm({ kind: "ban", m }),
        testId: "member-ban",
      },
    ];
  }

  return (
    <div className="glass space-y-3 !rounded-3xl p-4" data-testid="members-tab">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-semibold">
          {community.member_count}{" "}
          {community.member_count === 1 ? "miembro" : "miembros"}
        </h2>
        {moderate ? (
          <Segmented
            value={tab}
            onChange={setTab}
            size="sm"
            options={[
              { value: "active", label: "Miembros" },
              {
                value: "pending",
                label: pending ? `Solicitudes · ${pending}` : "Solicitudes",
              },
              { value: "banned", label: "Vetados" },
            ]}
          />
        ) : null}
      </div>
      {list.isPending ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12" />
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
          icon={<UsersRound />}
          title={
            status === "pending"
              ? "No hay solicitudes"
              : status === "banned"
                ? "Nadie está vetado"
                : "Sin miembros"
          }
          description={
            status === "pending"
              ? "Las peticiones para entrar en la comunidad aparecerán aquí."
              : undefined
          }
        />
      ) : (
        <ul className="space-y-1" data-testid={`members-${status}`}>
          {rows.map((m) => {
            const custom = m.custom_role_id
              ? roleById.get(m.custom_role_id)
              : undefined;
            const muted = !!m.muted_until && Date.parse(m.muted_until) > now;
            return (
              <li
                key={m.user_id}
                className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.03]"
                data-testid="member-row"
              >
                <Avatar profile={m.profile} size={38} link={!!m.profile} />
                <div className="min-w-0 flex-1">
                  {m.profile ? (
                    <NameLine profile={m.profile} />
                  ) : (
                    <p className="text-[13px] text-muted">
                      Cuenta no disponible
                    </p>
                  )}
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                    <RoleBadge role={m.role} />
                    {custom ? (
                      <span
                        className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                        style={{
                          background: `${custom.color}26`,
                          color: custom.color,
                        }}
                      >
                        {custom.name}
                      </span>
                    ) : null}
                    {muted ? (
                      <span className="inline-flex items-center gap-1 text-orange">
                        <Clock className="size-3" /> Silenciado
                      </span>
                    ) : null}
                  </p>
                </div>
                {status === "pending" ? (
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        a.answer.mutate(
                          { user: m.user_id, accept: false },
                          done("Solicitud rechazada"),
                        )
                      }
                    >
                      Rechazar
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() =>
                        a.answer.mutate(
                          { user: m.user_id, accept: true },
                          done("Solicitud aceptada"),
                        )
                      }
                      data-testid="member-accept"
                    >
                      Aceptar
                    </Button>
                  </div>
                ) : status === "banned" ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      a.ban.mutate(
                        { user: m.user_id, ban: false },
                        done("Veto retirado"),
                      )
                    }
                  >
                    Retirar veto
                  </Button>
                ) : (
                  <Menu
                    buttonClassName="size-8"
                    items={itemsFor(m)}
                    testId="member-menu"
                    label="Opciones del miembro"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {list.hasNextPage ? (
        <Button
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={() => void list.fetchNextPage()}
          disabled={list.isFetchingNextPage}
        >
          {list.isFetchingNextPage ? (
            <Loader2 className="animate-spin" />
          ) : null}
          Cargar más
        </Button>
      ) : null}

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={
          confirm?.kind === "transfer"
            ? `¿Transferir la propiedad a ${confirm.m.profile?.display_name ?? "este admin"}?`
            : confirm?.kind === "ban"
              ? `¿Vetar a ${confirm.m.profile?.display_name ?? "este miembro"}?`
              : `¿Expulsar a ${confirm?.m.profile?.display_name ?? "este miembro"}?`
        }
        description={
          confirm?.kind === "transfer"
            ? "Pasará a ser propietario y tú quedarás como admin. Solo esa persona podrá devolvértela."
            : confirm?.kind === "ban"
              ? "Saldrá de la comunidad y no podrá volver a entrar mientras el veto siga activo."
              : "Saldrá de la comunidad. Podrá volver a unirse (o pedirlo, si es privada)."
        }
        confirmLabel={
          confirm?.kind === "transfer"
            ? "Transferir"
            : confirm?.kind === "ban"
              ? "Vetar"
              : "Expulsar"
        }
        danger={confirm?.kind !== "transfer"}
        onConfirm={() => {
          if (!confirm) return;
          const user = confirm.m.user_id;
          if (confirm.kind === "kick")
            a.kick.mutate(user, done("Miembro expulsado"));
          else if (confirm.kind === "ban")
            a.ban.mutate({ user, ban: true }, done("Miembro vetado"));
          else a.transfer.mutate(user, done("Propiedad transferida"));
        }}
      />
    </div>
  );
}
