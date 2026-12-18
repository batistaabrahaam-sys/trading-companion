"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, Search, UsersRound } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/panel";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { createGroup, startDirect } from "@/lib/social/messages";
import { usePeopleList, useSearchPeople } from "@/lib/social/people";
import type { SocialProfile } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";

export function PersonRow({
  p,
  onClick,
  selected,
}: {
  p: SocialProfile;
  onClick: () => void;
  selected?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-pressed={selected}
        className={cn(
          "flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/[0.05]",
          selected && "bg-accent/10",
        )}
        data-testid="pick-person"
      >
        <Avatar profile={p} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">
            {p.display_name}
          </span>
          <span className="block truncate text-[11px] text-muted">
            @{p.username}
          </span>
        </span>
        {selected ? <Check className="size-4 text-accent" /> : null}
      </button>
    </li>
  );
}

/** People to pick from: search results, or the people you follow / your followers. */
export function usePickList(kind: "following" | "followers", q: string) {
  const { userId } = useSocial();
  const base = usePeopleList(userId, kind);
  const search = useSearchPeople(q);
  const term = q.trim().toLowerCase();
  const own = (base.data?.pages.flat() ?? [])
    .map((r) => r.person)
    .filter((p): p is SocialProfile => !!p);
  if (kind === "followers") {
    // groups: only followers can be added, so filter that list
    return {
      pending: base.isPending,
      people: own.filter(
        (p) =>
          !term ||
          p.display_name.toLowerCase().includes(term) ||
          p.username.includes(term),
      ),
    };
  }
  if (term.length >= 2)
    return {
      pending: search.isPending,
      people: (search.data ?? []).filter((p) => p.id !== userId),
    };
  return { pending: base.isPending, people: own };
}

export function NewChatDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"direct" | "group">("direct");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<SocialProfile[]>([]);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const list = usePickList(mode === "group" ? "followers" : "following", q);

  function close() {
    setQ("");
    setPicked([]);
    setTitle("");
    onOpenChange(false);
  }

  async function openDirect(p: SocialProfile) {
    setBusy(true);
    try {
      const id = await startDirect(p.id);
      close();
      router.push(`/app/social/messages/${id}`);
    } catch (e) {
      toast.error(socialErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function makeGroup() {
    setBusy(true);
    try {
      const id = await createGroup(
        title,
        picked.map((p) => p.id),
      );
      toast.success("Grupo creado");
      close();
      router.push(`/app/social/messages/${id}`);
    } catch (e) {
      toast.error(socialErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => (v ? onOpenChange(true) : close())}
    >
      <DialogContent title="Nuevo chat" className="max-w-md">
        <div className="space-y-3" data-testid="new-chat-dialog">
          <Segmented
            value={mode}
            onChange={(v) => {
              setMode(v);
              setPicked([]);
            }}
            className="w-full"
            size="sm"
            options={[
              { value: "direct", label: "Mensaje" },
              { value: "group", label: "Grupo" },
            ]}
          />
          {mode === "group" ? (
            <>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value.slice(0, 60))}
                placeholder="Nombre del grupo"
                aria-label="Nombre del grupo"
                data-testid="group-title"
              />
              <p className="text-[11px] text-muted">
                Puedes añadir a personas que te siguen. Con cuentas protegidas
                hace falta que os sigáis mutuamente.
              </p>
            </>
          ) : (
            <p className="text-[11px] text-muted">
              Cada persona decide quién puede escribirle. Si no os conocéis, tu
              primer mensaje llegará como solicitud.
            </p>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={
                mode === "group" ? "Filtrar seguidores" : "Buscar personas"
              }
              aria-label="Buscar personas"
              className="pl-9"
              data-testid="new-chat-search"
            />
          </div>
          <div className="max-h-72 overflow-y-auto">
            {list.pending ? (
              <Skeleton className="h-24" />
            ) : !list.people.length ? (
              <p className="py-6 text-center text-[12px] text-muted">
                {mode === "group"
                  ? "Todavía no tienes seguidores para añadir."
                  : "Busca por nombre o @usuario."}
              </p>
            ) : (
              <ul className="space-y-0.5">
                {list.people.map((p) => (
                  <PersonRow
                    key={p.id}
                    p={p}
                    selected={picked.some((x) => x.id === p.id)}
                    onClick={() =>
                      mode === "direct"
                        ? void openDirect(p)
                        : setPicked((cur) =>
                            cur.some((x) => x.id === p.id)
                              ? cur.filter((x) => x.id !== p.id)
                              : [...cur, p].slice(0, 99),
                          )
                    }
                  />
                ))}
              </ul>
            )}
          </div>
          {mode === "group" ? (
            <Button
              variant="primary"
              className="w-full"
              disabled={busy || !title.trim() || !picked.length}
              onClick={() => void makeGroup()}
              data-testid="group-create"
            >
              {busy ? <Loader2 className="animate-spin" /> : <UsersRound />}
              Crear grupo{picked.length ? ` con ${picked.length}` : ""}
            </Button>
          ) : busy ? (
            <p className="flex items-center justify-center gap-2 text-xs text-muted">
              <Loader2 className="size-3.5 animate-spin" /> Abriendo chat…
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
