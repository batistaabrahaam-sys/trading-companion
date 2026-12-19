"use client";

import Link from "next/link";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Ban,
  Bell,
  DoorOpen,
  Lock,
  MessageCircle,
  ShieldCheck,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useRefreshAccount, useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { NOTIF_PREFS } from "@/lib/social/notifications";
import { useBlock, useBlockedPeople, useMute } from "@/lib/social/people";
import {
  leaveSocialHub,
  useNotifPrefs,
  useSetNotifPrefs,
  useUpdateProfile,
} from "@/lib/social/profile";
import type { DmPolicy } from "@/lib/social/types";
import { Avatar } from "./avatar";
import { COMMUNITY_RULES } from "./onboarding";

const DM_LABEL: Record<DmPolicy, string> = {
  everyone: "Cualquiera (los desconocidos envían una solicitud)",
  following: "Personas a las que sigo",
  mutual: "Solo seguidores mutuos",
  nobody: "Nadie",
};

function Card({
  icon,
  title,
  children,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="glass !rounded-2xl p-5">
      <h2 className="flex items-center gap-2 text-[14px] font-semibold [&_svg]:size-4 [&_svg]:text-accent">
        {icon}
        {title}
      </h2>
      {description ? (
        <p className="mt-1 text-[12px] text-muted">{description}</p>
      ) : null}
      <div className="mt-4 space-y-3">{children}</div>
    </section>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{label}</p>
        {hint ? <p className="text-[11px] text-muted">{hint}</p> : null}
      </div>
      {children}
    </div>
  );
}

function PeopleList({ kind }: { kind: "blocked" | "muted" }) {
  const { userId } = useSocial();
  const q = useBlockedPeople(kind);
  const block = useBlock(userId);
  const mute = useMute(userId);
  if (q.isPending) return <Skeleton className="h-10" />;
  const rows = (q.data ?? []).filter((r) => r.person);
  if (!rows.length)
    return (
      <p className="text-[12px] text-muted">
        {kind === "blocked"
          ? "No has bloqueado a nadie."
          : "No has silenciado a nadie."}
      </p>
    );
  return (
    <ul className="space-y-1">
      {rows.map(({ person: p }) => (
        <li key={p!.id} className="flex items-center gap-3">
          <Avatar profile={p} size={32} />
          <span className="min-w-0 flex-1 truncate text-[13px]">
            {p!.display_name} <span className="text-muted">@{p!.username}</span>
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              kind === "blocked"
                ? block.mutate(
                    { id: p!.id, block: false },
                    {
                      onSuccess: () => toast.success("Desbloqueada"),
                      onError: (e) => toast.error(socialErrorMessage(e)),
                    },
                  )
                : mute.mutate(
                    { id: p!.id, mute: false },
                    {
                      onSuccess: () => toast.success("Ya no está silenciada"),
                      onError: (e) => toast.error(socialErrorMessage(e)),
                    },
                  )
            }
          >
            {kind === "blocked" ? "Desbloquear" : "Quitar silencio"}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function SettingsView() {
  const { userId, profile, me } = useSocial();
  const router = useRouter();
  const refresh = useRefreshAccount();
  const save = useUpdateProfile();
  const prefs = useNotifPrefs(userId);
  const setPrefs = useSetNotifPrefs(userId);
  const [leave, setLeave] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const patch = (p: Parameters<typeof save.mutate>[0]["patch"], ok: string) =>
    save.mutate(
      { userId, current: profile, patch: p },
      {
        onSuccess: () => toast.success(ok),
        onError: (e) => toast.error(socialErrorMessage(e)),
      },
    );

  const dmOptions: DmPolicy[] = me.protected
    ? ["mutual", "nobody"]
    : ["everyone", "following", "mutual", "nobody"];

  return (
    <div className="space-y-4" data-testid="social-settings">
      {me.staff ? (
        <Link
          href="/app/social/moderation"
          className="glass glass-lift flex items-center gap-3 !rounded-2xl p-4 text-[13px]"
          data-testid="settings-moderation"
        >
          <ShieldCheck className="size-5 shrink-0 text-accent" />
          <span className="flex-1">
            <span className="block font-semibold">Moderación</span>
            <span className="text-muted">
              Denuncias pendientes e historial de decisiones del equipo.
            </span>
          </span>
        </Link>
      ) : null}
      {me.protected ? (
        <section className="flex gap-3 rounded-2xl border border-accent/25 bg-accent/8 p-4 text-[13px]">
          <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent" />
          <div className="space-y-1">
            <p className="font-semibold">Cuenta protegida</p>
            <p className="text-fg/80">
              Como eres menor de 18 años, tu perfil es siempre privado, solo te
              escriben seguidores mutuos, no apareces en búsquedas ni
              sugerencias para desconocidos, tus Moments nunca son públicos y en
              las salas en directo participas como oyente.
            </p>
          </div>
        </section>
      ) : null}

      <Card icon={<Lock />} title="Privacidad">
        <Row
          label="Cuenta privada"
          hint={
            profile.visibility === "private"
              ? "Solo tus seguidores aprobados ven tus publicaciones."
              : "Cualquier miembro puede ver tus publicaciones."
          }
        >
          <Switch
            checked={profile.visibility === "private"}
            disabled={me.protected || save.isPending}
            aria-label="Cuenta privada"
            data-testid="privacy-switch"
            onCheckedChange={(v) =>
              patch(
                { visibility: v ? "private" : "public" },
                v ? "Tu cuenta ahora es privada" : "Tu cuenta ahora es pública",
              )
            }
          />
        </Row>
      </Card>

      <Card
        icon={<MessageCircle />}
        title="Mensajes"
        description="Quien no esté permitido no puede iniciar un chat contigo. Las solicitudes de desconocidos llevan un solo mensaje hasta que las aceptes."
      >
        <Select
          value={profile.dm_policy}
          aria-label="Quién puede enviarte mensajes"
          data-testid="dm-policy"
          onChange={(e) =>
            patch(
              { dm_policy: e.target.value as DmPolicy },
              "Preferencia de mensajes guardada",
            )
          }
        >
          {dmOptions.map((o) => (
            <option key={o} value={o}>
              {DM_LABEL[o]}
            </option>
          ))}
        </Select>
      </Card>

      <Card
        icon={<Bell />}
        title="Notificaciones"
        description="Las notificaciones de personas bloqueadas o silenciadas nunca te llegan."
      >
        {prefs.isPending ? (
          <Skeleton className="h-40" />
        ) : (
          NOTIF_PREFS.map((g) => {
            const on = g.key.every((k) => prefs.data?.[k] !== false);
            return (
              <Row key={g.label} label={g.label}>
                <Switch
                  checked={on}
                  aria-label={g.label}
                  onCheckedChange={(v) => {
                    const next = { ...(prefs.data ?? {}) };
                    for (const k of g.key) {
                      if (v) delete next[k];
                      else next[k] = false;
                    }
                    setPrefs.mutate(next, {
                      onError: (e) => toast.error(socialErrorMessage(e)),
                    });
                  }}
                />
              </Row>
            );
          })
        )}
      </Card>

      <Card
        icon={<Ban />}
        title="Cuentas bloqueadas"
        description="No ven tu perfil ni tu contenido y no pueden escribirte. No se les avisa."
      >
        <PeopleList kind="blocked" />
      </Card>
      <Card
        icon={<VolumeX />}
        title="Cuentas silenciadas"
        description="Sigues conectado, pero no ves sus publicaciones, Moments ni notificaciones."
      >
        <PeopleList kind="muted" />
      </Card>

      <Card icon={<ShieldCheck />} title="Normas y seguridad">
        <ul className="space-y-1.5 text-[13px] text-fg/85">
          {COMMUNITY_RULES.map((r) => (
            <li key={r} className="flex gap-2">
              <span className="mt-2 size-1 shrink-0 rounded-full bg-accent" />
              {r}
            </li>
          ))}
        </ul>
        <p className="text-[12px] text-muted">
          Social Hub nunca te pedirá datos bancarios, credenciales de bróker ni
          resultados de tu cuenta. Si alguien lo hace, denúncialo desde su
          perfil o mensaje. De tu fecha de nacimiento solo guardamos el día en
          que cumples 18 años, para aplicar la protección de menores.
        </p>
      </Card>

      <Card
        icon={<DoorOpen />}
        title="Salir de Social Hub"
        description="Borra tu perfil social, tus publicaciones, comentarios, Moments, mensajes y archivos subidos. Tus datos de Penguin Companion (diario, tareas, ajustes…) no se tocan."
      >
        <Button
          variant="danger"
          onClick={() => setLeave(true)}
          disabled={leaving}
          data-testid="leave-social"
        >
          {leaving ? "Borrando…" : "Borrar mi perfil social"}
        </Button>
      </Card>

      <ConfirmDialog
        open={leave}
        onOpenChange={setLeave}
        title="¿Borrar tu perfil social?"
        description="Se eliminará todo tu contenido de Social Hub. No se puede deshacer."
        confirmLabel="Borrar definitivamente"
        danger
        onConfirm={() => {
          setLeaving(true);
          void leaveSocialHub(userId)
            .then(async () => {
              toast.success("Tu perfil social se ha borrado");
              await refresh();
              router.replace("/app/social");
            })
            .catch((e) => toast.error(socialErrorMessage(e)))
            .finally(() => setLeaving(false));
        }}
      />
    </div>
  );
}
