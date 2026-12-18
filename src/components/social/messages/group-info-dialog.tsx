"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Check,
  Crown,
  LogOut,
  Search,
  Shield,
  ShieldOff,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { type Conversation, useConvActions } from "@/lib/social/messages";
import type { SocialProfile } from "@/lib/social/types";
import { Avatar } from "../avatar";
import { PersonRow, usePickList } from "./new-chat-dialog";

const ROLE_LABEL = { owner: "Creador", admin: "Admin", member: "" } as const;

function AddPeople({
  conv,
  onDone,
}: {
  conv: Conversation;
  onDone: () => void;
}) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<SocialProfile[]>([]);
  const list = usePickList("followers", q);
  const { add } = useConvActions(conv.id);
  const inGroup = new Set(conv.members.map((m) => m.user_id));
  const people = list.people.filter((p) => !inGroup.has(p.id));
  return (
    <div className="space-y-2.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filtrar seguidores"
          aria-label="Filtrar seguidores"
          className="pl-9"
        />
      </div>
      <div className="max-h-60 overflow-y-auto">
        {list.pending ? (
          <Skeleton className="h-20" />
        ) : !people.length ? (
          <p className="py-5 text-center text-[12px] text-muted">
            No hay más seguidores que puedas añadir.
          </p>
        ) : (
          <ul className="space-y-0.5">
            {people.map((p) => (
              <PersonRow
                key={p.id}
                p={p}
                selected={picked.some((x) => x.id === p.id)}
                onClick={() =>
                  setPicked((cur) =>
                    cur.some((x) => x.id === p.id)
                      ? cur.filter((x) => x.id !== p.id)
                      : [...cur, p],
                  )
                }
              />
            ))}
          </ul>
        )}
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancelar
        </Button>
        <Button
          variant="primary"
          disabled={!picked.length || add.isPending}
          onClick={() =>
            add.mutate(
              picked.map((p) => p.id),
              {
                onSuccess: () => {
                  toast.success(
                    picked.length === 1
                      ? "Persona añadida"
                      : "Personas añadidas",
                  );
                  onDone();
                },
                onError: (e) => toast.error(socialErrorMessage(e)),
              },
            )
          }
          data-testid="group-add-confirm"
        >
          <UserPlus /> Añadir{picked.length ? ` (${picked.length})` : ""}
        </Button>
      </div>
    </div>
  );
}

export function GroupInfoDialog({
  conv,
  open,
  onOpenChange,
}: {
  conv: Conversation;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { userId } = useSocial();
  const router = useRouter();
  const actions = useConvActions(conv.id);
  const mine = conv.members.find((m) => m.user_id === userId);
  const isAdmin = mine?.role === "owner" || mine?.role === "admin";
  const [title, setTitle] = useState(conv.title ?? "");
  const [adding, setAdding] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          title={adding ? "Añadir personas" : "Información del grupo"}
          description={`${conv.member_count} de 100 miembros`}
          className="max-w-md"
        >
          {adding ? (
            <AddPeople conv={conv} onDone={() => setAdding(false)} />
          ) : (
            <div className="space-y-4" data-testid="group-info">
              {isAdmin ? (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    actions.rename.mutate(title.trim(), {
                      onSuccess: () => toast.success("Nombre actualizado"),
                      onError: fail,
                    });
                  }}
                >
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value.slice(0, 60))}
                    aria-label="Nombre del grupo"
                    data-testid="group-rename"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    variant="glass"
                    aria-label="Guardar nombre"
                    disabled={
                      !title.trim() ||
                      title.trim() === conv.title ||
                      actions.rename.isPending
                    }
                  >
                    <Check />
                  </Button>
                </form>
              ) : null}
              {isAdmin ? (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setAdding(true)}
                  disabled={conv.member_count >= 100}
                  data-testid="group-add"
                >
                  <UserPlus /> Añadir personas
                </Button>
              ) : null}
              <ul
                className="max-h-72 space-y-0.5 overflow-y-auto"
                data-testid="group-members"
              >
                {conv.members.map((m) => {
                  const canRemove =
                    m.user_id !== userId &&
                    (mine?.role === "owner" ||
                      (mine?.role === "admin" && m.role === "member"));
                  const canRole = mine?.role === "owner" && m.role !== "owner";
                  return (
                    <li
                      key={m.user_id}
                      className="flex items-center gap-3 rounded-xl px-2 py-1.5"
                    >
                      <Avatar profile={m.profile} size={36} />
                      <span className="min-w-0 flex-1">
                        {m.profile ? (
                          <Link
                            href={`/app/social/u/${m.profile.username}`}
                            className="block truncate text-[13px] font-medium hover:underline"
                          >
                            {m.profile.display_name}
                            {m.user_id === userId ? " (tú)" : ""}
                          </Link>
                        ) : (
                          <span className="block text-[13px] text-muted">
                            Usuario no disponible
                          </span>
                        )}
                        {m.profile ? (
                          <span className="block truncate text-[11px] text-muted">
                            @{m.profile.username}
                          </span>
                        ) : null}
                      </span>
                      {m.role !== "member" ? (
                        <span className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-[10.5px] text-muted">
                          {m.role === "owner" ? (
                            <Crown className="size-3" />
                          ) : (
                            <Shield className="size-3" />
                          )}
                          {ROLE_LABEL[m.role]}
                        </span>
                      ) : null}
                      <Menu
                        items={[
                          {
                            label: "Hacer admin",
                            icon: <Shield />,
                            hidden: !canRole || m.role === "admin",
                            onSelect: () =>
                              actions.setRole.mutate(
                                { id: m.user_id, role: "admin" },
                                { onError: fail },
                              ),
                          },
                          {
                            label: "Quitar admin",
                            icon: <ShieldOff />,
                            hidden: !canRole || m.role !== "admin",
                            onSelect: () =>
                              actions.setRole.mutate(
                                { id: m.user_id, role: "member" },
                                { onError: fail },
                              ),
                          },
                          {
                            label: "Eliminar del grupo",
                            icon: <UserMinus />,
                            danger: true,
                            hidden: !canRemove,
                            testId: "group-remove",
                            onSelect: () =>
                              actions.removeMember.mutate(m.user_id, {
                                onError: fail,
                              }),
                          },
                        ]}
                      />
                    </li>
                  );
                })}
              </ul>
              <Button
                variant="danger"
                className="w-full"
                onClick={() => setLeaving(true)}
                data-testid="group-leave"
              >
                <LogOut /> Salir del grupo
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title="¿Salir del grupo?"
        description={
          mine?.role === "owner" && conv.member_count > 1
            ? "Otra persona del grupo pasará a ser la creadora. No podrás volver a menos que alguien te añada."
            : "No podrás volver a menos que alguien te añada."
        }
        confirmLabel="Salir"
        danger
        onConfirm={() =>
          actions.leave.mutate(
            { userId },
            {
              onSuccess: () => {
                onOpenChange(false);
                router.push("/app/social/messages");
              },
              onError: fail,
            },
          )
        }
      />
    </>
  );
}
