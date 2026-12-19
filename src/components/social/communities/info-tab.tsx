"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Loader2,
  Pencil,
  Plus,
  ScrollText,
  Settings2,
  ShieldCheck,
  Tag,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckButton } from "@/components/ui/checkbox";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import {
  ErrorState,
  GlassPanel,
  PanelHeader,
  Skeleton,
} from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import {
  type CommunityState,
  type CustomRole,
  PERMS,
  type Perm,
  useCommunityActions,
  useCommunityRoles,
  useCommunityStaff,
  useRoleActions,
} from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import { topicLabel } from "@/lib/social/topics";
import { Avatar, NameLine } from "../avatar";
import { RoleBadge, VisibilityBadge } from "./community-bits";
import { CommunityFormDialog } from "./community-form";

const COLORS = [
  "#60a5fa",
  "#34d399",
  "#f59e0b",
  "#f472b6",
  "#a78bfa",
  "#f87171",
  "#2dd4bf",
  "#e5e7eb",
];

export function InfoTab({ state }: { state: CommunityState }) {
  const { community, me } = state;
  const isAdmin =
    me?.status === "active" && (me.role === "owner" || me.role === "admin");
  const staff = useCommunityStaff(community.id);
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="info-tab">
      <div className="space-y-4">
        <GlassPanel level="subtle">
          <PanelHeader title="Sobre la comunidad" icon={<ScrollText />} />
          <p className="text-[13px] whitespace-pre-wrap text-fg/85">
            {community.description || "Sin descripción todavía."}
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-3 text-[12px] text-muted">
            <VisibilityBadge visibility={community.visibility} />
            <span>{topicLabel(community.category)}</span>
            <span>
              Creada el{" "}
              {new Date(community.created_at).toLocaleDateString("es-ES", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </span>
          </p>
        </GlassPanel>
        <RulesCard rules={community.rules} />
      </div>
      <div className="space-y-4">
        <GlassPanel level="subtle">
          <PanelHeader title="Equipo" icon={<ShieldCheck />} />
          {staff.isPending ? (
            <Skeleton className="h-16" />
          ) : staff.isError ? (
            <ErrorState
              message={socialErrorMessage(staff.error)}
              onRetry={() => void staff.refetch()}
            />
          ) : (
            <ul className="space-y-2" data-testid="community-staff">
              {staff.data.map((m) => (
                <li key={m.user_id} className="flex items-center gap-2.5">
                  <Avatar profile={m.profile} size={32} link={!!m.profile} />
                  {m.profile ? (
                    <NameLine profile={m.profile} className="flex-1" />
                  ) : (
                    <span className="flex-1" />
                  )}
                  <RoleBadge role={m.role} />
                </li>
              ))}
            </ul>
          )}
        </GlassPanel>
        {isAdmin ? <AdminCard state={state} /> : null}
      </div>
    </div>
  );
}

export function RulesCard({ rules }: { rules: string[] }) {
  return (
    <GlassPanel level="subtle">
      <PanelHeader title="Normas" icon={<ScrollText />} />
      {rules.length ? (
        <ol className="space-y-2" data-testid="community-rules">
          {rules.map((r, i) => (
            <li key={i} className="flex gap-2.5 text-[13px]">
              <span className="grid size-5 shrink-0 place-items-center rounded-md bg-white/[0.06] text-[11px] font-semibold text-muted">
                {i + 1}
              </span>
              <span className="text-fg/85">{r}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-[12.5px] text-muted">
          Esta comunidad no ha publicado normas propias. Se aplican las normas
          generales de Social Hub: respeto, nada de estafas ni promesas de
          ganancias.
        </p>
      )}
    </GlassPanel>
  );
}

function AdminCard({ state }: { state: CommunityState }) {
  const router = useRouter();
  const { community, me } = state;
  const roles = useCommunityRoles(community.id);
  const roleActions = useRoleActions(community.id);
  const { remove } = useCommunityActions(community);
  const [editing, setEditing] = useState(false);
  const [role, setRole] = useState<CustomRole | "new" | null>(null);
  const [confirm, setConfirm] = useState<"delete" | CustomRole | null>(null);
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));
  return (
    <GlassPanel level="subtle" data-testid="community-admin">
      <PanelHeader title="Administración" icon={<Settings2 />} />
      <div className="space-y-4">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setEditing(true)}
          data-testid="community-edit"
        >
          <Pencil /> Editar nombre, portada, normas y acceso
        </Button>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[12.5px] font-semibold">Roles personalizados</p>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setRole("new")}
              disabled={(roles.data?.length ?? 0) >= 20}
              data-testid="role-new"
            >
              <Plus /> Nuevo rol
            </Button>
          </div>
          <p className="text-[11.5px] text-muted">
            Dan permisos concretos a miembros sin hacerlos moderadores.
            Asígnalos desde la pestaña Miembros.
          </p>
          {roles.isPending ? (
            <Skeleton className="h-10" />
          ) : roles.isError ? (
            <ErrorState
              message={socialErrorMessage(roles.error)}
              onRetry={() => void roles.refetch()}
            />
          ) : !roles.data.length ? (
            <p className="text-[12px] text-muted">
              Aún no hay roles personalizados.
            </p>
          ) : (
            <ul className="space-y-1" data-testid="role-list">
              {roles.data.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/[0.03]"
                >
                  <Tag className="size-3.5" style={{ color: r.color }} />
                  <span className="flex-1 text-[13px] font-medium">
                    {r.name}
                  </span>
                  <span className="text-[11px] text-muted">
                    {r.permissions.length}{" "}
                    {r.permissions.length === 1 ? "permiso" : "permisos"}
                  </span>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Editar ${r.name}`}
                    onClick={() => setRole(r)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Eliminar ${r.name}`}
                    onClick={() => setConfirm(r)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {me?.role === "owner" ? (
          <div className="space-y-1.5 rounded-2xl border border-danger/25 bg-danger/[0.05] p-3">
            <p className="text-[12.5px] font-semibold text-danger">
              Zona peligrosa
            </p>
            <p className="text-[11.5px] text-muted">
              Para dejar la comunidad sin borrarla, transfiere la propiedad a un
              admin desde Miembros.
            </p>
            <Button
              size="sm"
              variant="danger"
              onClick={() => setConfirm("delete")}
              data-testid="community-delete"
            >
              <Trash2 /> Eliminar comunidad
            </Button>
          </div>
        ) : null}
      </div>

      <CommunityFormDialog
        open={editing}
        onOpenChange={setEditing}
        community={community}
      />
      {role ? (
        <RoleDialog
          role={role === "new" ? undefined : role}
          busy={roleActions.save.isPending}
          onClose={() => setRole(null)}
          onSave={(r) =>
            roleActions.save.mutate(
              { ...r, id: role === "new" ? undefined : role.id },
              {
                onSuccess: () => {
                  toast.success("Rol guardado");
                  setRole(null);
                },
                onError: fail,
              },
            )
          }
        />
      ) : null}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(v) => !v && setConfirm(null)}
        title={
          confirm === "delete"
            ? `¿Eliminar ${community.name}?`
            : `¿Eliminar el rol «${(confirm as CustomRole | null)?.name ?? ""}»?`
        }
        description={
          confirm === "delete"
            ? "Se borrarán para siempre los canales, mensajes, eventos y publicaciones de la comunidad."
            : "Quien lo tenga asignado perderá esos permisos."
        }
        confirmLabel="Eliminar"
        danger
        onConfirm={() => {
          if (confirm === "delete")
            remove.mutate(community.cover_path, {
              onSuccess: () => {
                toast.success("Comunidad eliminada");
                router.push("/app/social/communities");
              },
              onError: fail,
            });
          else if (confirm)
            roleActions.remove.mutate(confirm.id, { onError: fail });
        }}
      />
    </GlassPanel>
  );
}

function RoleDialog({
  role,
  busy,
  onClose,
  onSave,
}: {
  role?: CustomRole;
  busy: boolean;
  onClose: () => void;
  onSave: (r: { name: string; color: string; permissions: Perm[] }) => void;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [color, setColor] = useState(role?.color ?? COLORS[0]);
  const [perms, setPerms] = useState<Perm[]>(role?.permissions ?? []);
  const valid = name.trim().length >= 2 && name.trim().length <= 30;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        title={role ? "Editar rol" : "Nuevo rol"}
        className="max-w-md"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) onSave({ name: name.trim(), color, permissions: perms });
          }}
          data-testid="role-form"
        >
          <Field label="Nombre">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={30}
              placeholder="ej. Mentor"
              data-testid="role-name"
            />
          </Field>
          <Field label="Color">
            <div
              className="flex flex-wrap gap-2"
              role="radiogroup"
              aria-label="Color"
            >
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                  className="size-7 rounded-full border-2 transition"
                  style={{
                    background: c,
                    borderColor: color === c ? "rgb(var(--fg))" : "transparent",
                  }}
                />
              ))}
            </div>
          </Field>
          <Field label="Permisos">
            <div className="space-y-2">
              {PERMS.map((p) => {
                const toggle = () =>
                  setPerms((cur) =>
                    cur.includes(p.key)
                      ? cur.filter((x) => x !== p.key)
                      : [...cur, p.key],
                  );
                return (
                  <div
                    key={p.key}
                    className="flex items-center gap-2.5 text-[13px]"
                    data-testid={`perm-${p.key}`}
                  >
                    <CheckButton
                      checked={perms.includes(p.key)}
                      onChange={toggle}
                      label={p.label}
                    />
                    <span className="cursor-pointer" onClick={toggle}>
                      {p.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!valid || busy}
              data-testid="role-save"
            >
              {busy ? <Loader2 className="animate-spin" /> : null}
              Guardar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
