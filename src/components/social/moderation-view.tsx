"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  Ban,
  Check,
  EyeOff,
  ExternalLink,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  Skeleton,
} from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { profileHref, timeAgo } from "@/lib/social/format";
import {
  ACTION_LABEL,
  type LogRow,
  type QueueItem,
  REASON_LABEL,
  SUSPEND_DAYS,
  TARGET_LABEL,
  useModerate,
  useModerationLog,
  useModerationQueue,
} from "@/lib/social/moderation";
import { cn } from "@/lib/utils";

const URGENT = new Set(["minor_safety", "scam", "impersonation"]);
const daysLabel = (d: number) =>
  d === 1 ? "1 día" : d === 365 ? "1 año" : `${d} días`;
const dateLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function SuspendDialog({
  item,
  onClose,
}: {
  item: QueueItem | null;
  onClose: () => void;
}) {
  const moderate = useModerate();
  const [days, setDays] = useState("7");
  const [note, setNote] = useState("");
  const [alsoHide, setAlsoHide] = useState(true);
  // also confirms a hide done by the report threshold, so the author is told
  const canHide = !!item?.can_hide && !item.gone;
  const submit = async () => {
    if (!item) return;
    try {
      await moderate.mutateAsync({
        type: item.target_type,
        target: item.target_id,
        action: "suspend",
        days: Number(days),
        note,
      });
      if (canHide && alsoHide)
        await moderate.mutateAsync({
          type: item.target_type,
          target: item.target_id,
          action: "hide",
          note,
        });
      toast.success(`Cuenta suspendida durante ${daysLabel(Number(days))}`);
      onClose();
    } catch (e) {
      toast.error(socialErrorMessage(e));
    }
  };
  return (
    <Dialog open={!!item} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        title="Suspender la cuenta"
        description={`${item?.author_name ?? ""} podrá leer, pero no publicar, comentar, escribir mensajes ni abrir salas. Se le avisa sin mostrar quién decide.`}
        className="max-w-md"
      >
        <div className="space-y-3.5" data-testid="suspend-form">
          <Field group label="Duración">
            <Segmented
              value={days}
              onChange={setDays}
              size="sm"
              options={SUSPEND_DAYS.map((d) => ({
                value: String(d),
                label: daysLabel(d),
              }))}
            />
          </Field>
          <Field label="Motivo (solo lo ve el equipo)">
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={3}
            />
          </Field>
          {canHide ? (
            <label className="flex items-center gap-2 text-[12.5px]">
              <input
                type="checkbox"
                checked={alsoHide}
                onChange={(e) => setAlsoHide(e.target.checked)}
                className="accent-[var(--color-accent)]"
              />
              {item?.is_hidden
                ? "Mantener oculto el contenido denunciado"
                : "Ocultar también el contenido denunciado"}
            </label>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={moderate.isPending}
              onClick={() => void submit()}
              data-testid="suspend-confirm"
            >
              {moderate.isPending ? <Loader2 className="animate-spin" /> : null}
              Suspender
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function QueueCard({
  item,
  now,
  onSuspend,
}: {
  item: QueueItem;
  now: number;
  onSuspend: (i: QueueItem) => void;
}) {
  const moderate = useModerate();
  const [note, setNote] = useState("");
  const suspended =
    item.author_suspended_until &&
    new Date(item.author_suspended_until).getTime() > now;
  const act = (action: "dismiss" | "hide" | "unsuspend", ok: string) =>
    moderate.mutate(
      { type: item.target_type, target: item.target_id, action, note },
      {
        onSuccess: () =>
          toast.success(
            ok,
            action === "hide"
              ? {
                  action: {
                    label: "Deshacer",
                    onClick: () =>
                      moderate.mutate(
                        {
                          type: item.target_type,
                          target: item.target_id,
                          action: "restore",
                          note: "Deshecho",
                        },
                        { onError: (e) => toast.error(socialErrorMessage(e)) },
                      ),
                  },
                }
              : undefined,
          ),
        onError: (e) => toast.error(socialErrorMessage(e)),
      },
    );

  return (
    <li
      className="glass space-y-2.5 !rounded-2xl p-4"
      data-testid="mod-item"
      data-target={item.target_id}
    >
      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
        <span className="rounded-full bg-accent/12 px-2 py-0.5 font-semibold text-accent">
          {TARGET_LABEL[item.target_type]}
        </span>
        {item.reasons.map((r) => (
          <span
            key={r}
            className={cn(
              "rounded-full px-2 py-0.5",
              URGENT.has(r)
                ? "bg-danger/15 font-medium text-danger"
                : "bg-white/6 text-muted",
            )}
          >
            {REASON_LABEL[r]}
          </span>
        ))}
        <span className="ml-auto text-muted">
          {item.reporters} {item.reporters === 1 ? "persona" : "personas"} ·{" "}
          {timeAgo(item.last_at, now)}
        </span>
      </div>
      {item.gone ? (
        <p className="text-[12.5px] text-muted">
          El contenido ya no existe: solo queda descartar las denuncias.
        </p>
      ) : (
        <p className="glass-inset whitespace-pre-line break-words rounded-xl px-3 py-2 text-[13px] text-fg/90">
          {item.preview}
        </p>
      )}
      {item.details?.length ? (
        <ul className="space-y-1 text-[12px] text-muted">
          {item.details.map((d, i) => (
            <li key={i} className="break-words">
              «{d}»
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
        {item.author_username ? (
          <Link
            href={profileHref(item.author_username)}
            className="truncate text-fg/85 hover:text-fg"
          >
            {item.author_name}{" "}
            <span className="text-muted">@{item.author_username}</span>
          </Link>
        ) : null}
        {item.is_hidden ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-white/6 px-2 py-0.5">
            <EyeOff className="size-3" /> Oculto
          </span>
        ) : null}
        {suspended ? (
          <span className="rounded-full bg-orange/12 px-2 py-0.5 text-orange">
            Suspendida hasta el {dateLabel(item.author_suspended_until!)}
          </span>
        ) : null}
        {item.href ? (
          <Link
            href={item.href}
            className="ml-auto inline-flex items-center gap-1 text-accent hover:underline"
          >
            Abrir <ExternalLink className="size-3" />
          </Link>
        ) : null}
      </div>
      <Input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        placeholder="Nota interna (opcional)"
        aria-label="Nota interna"
        className="h-9 text-[12.5px]"
      />
      <div className="flex flex-wrap gap-2">
        {item.can_hide && !item.gone ? (
          <Button
            size="sm"
            variant="primary"
            disabled={moderate.isPending}
            onClick={() =>
              act(
                "hide",
                item.is_hidden ? "Se mantiene oculto" : "Contenido ocultado",
              )
            }
            data-testid="mod-hide"
          >
            <EyeOff /> {item.is_hidden ? "Mantener oculto" : "Ocultar"}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="glass"
          disabled={moderate.isPending}
          onClick={() => act("dismiss", "Denuncias descartadas")}
          data-testid="mod-dismiss"
        >
          <Check /> {item.is_hidden ? "Descartar y mostrar" : "Descartar"}
        </Button>
        {item.author_id && !item.gone ? (
          suspended ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={moderate.isPending}
              onClick={() => act("unsuspend", "Suspensión retirada")}
            >
              <RotateCcw /> Quitar suspensión
            </Button>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              className="text-danger"
              disabled={moderate.isPending}
              onClick={() => onSuspend(item)}
              data-testid="mod-suspend"
            >
              <Ban /> Suspender…
            </Button>
          )
        ) : null}
      </div>
    </li>
  );
}

function Queue() {
  const q = useModerationQueue(true);
  const [now] = useState(Date.now);
  const [suspend, setSuspend] = useState<QueueItem | null>(null);
  const items = q.data?.pages.flat() ?? [];
  if (q.isPending)
    return (
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-44 rounded-2xl" />
        ))}
      </div>
    );
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  if (!items.length)
    return (
      <div className="glass">
        <EmptyState
          icon={<ShieldCheck />}
          title="No hay denuncias pendientes"
          description="Cuando alguien denuncie algo, aparecerá aquí."
        />
      </div>
    );
  return (
    <>
      <ul className="space-y-3" data-testid="mod-queue">
        {items.map((i) => (
          <QueueCard
            key={`${i.target_type}:${i.target_id}`}
            item={i}
            now={now}
            onSuspend={setSuspend}
          />
        ))}
      </ul>
      {q.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            size="sm"
            variant="glass"
            disabled={q.isFetchingNextPage}
            onClick={() => void q.fetchNextPage()}
          >
            {q.isFetchingNextPage ? <Loader2 className="animate-spin" /> : null}
            Cargar más
          </Button>
        </div>
      ) : null}
      <SuspendDialog item={suspend} onClose={() => setSuspend(null)} />
    </>
  );
}

function HistoryList() {
  const q = useModerationLog(true);
  const moderate = useModerate();
  const [now] = useState(Date.now);
  if (q.isPending) return <Skeleton className="h-60 rounded-2xl" />;
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  const rows = q.data ?? [];
  if (!rows.length)
    return (
      <div className="glass">
        <EmptyState
          compact
          icon={<History />}
          title="Todavía no hay decisiones"
          description="Cada acción del equipo queda registrada aquí."
        />
      </div>
    );
  const undo = (r: LogRow) =>
    moderate.mutate(
      {
        type: r.action === "suspend" ? "user" : r.target_type,
        target: r.action === "suspend" ? r.author_id! : r.target_id,
        action: r.action === "suspend" ? "unsuspend" : "restore",
        note: "Deshecho desde el historial",
      },
      {
        onSuccess: () => toast.success("Deshecho"),
        onError: (e) => toast.error(socialErrorMessage(e)),
      },
    );
  return (
    <ul
      className="glass divide-y divide-white/6 !rounded-2xl"
      data-testid="mod-log"
    >
      {rows.map((r) => (
        <li
          key={r.id}
          className="flex flex-wrap items-start gap-x-3 gap-y-1 px-4 py-3 text-[12.5px]"
        >
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-medium">
              {ACTION_LABEL[r.action]}
              {r.suspend_days ? ` · ${daysLabel(r.suspend_days)}` : ""}
              <span className="font-normal text-muted">
                {" "}
                · {TARGET_LABEL[r.target_type]}
                {r.author ? ` de ${r.author.display_name}` : ""}
              </span>
            </p>
            {r.note ? <p className="break-words text-muted">{r.note}</p> : null}
            <p className="text-[11px] text-muted">
              {r.staff?.display_name ?? "Equipo"} · {timeAgo(r.created_at, now)}
              {r.reports
                ? ` · ${r.reports} ${r.reports === 1 ? "denuncia" : "denuncias"}`
                : ""}
            </p>
          </div>
          {r.action === "hide" || (r.action === "suspend" && r.author_id) ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={moderate.isPending}
              onClick={() => undo(r)}
            >
              <Undo2 /> Deshacer
            </Button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function ModerationView() {
  const { me } = useSocial();
  const [tab, setTab] = useState<"queue" | "log">("queue");
  if (!me.staff)
    return (
      <div className="glass">
        <EmptyState
          icon={<ShieldCheck />}
          title="Solo para el equipo de moderación"
          description="Si ves algo que incumple las normas, denúncialo desde su menú: el equipo lo revisará."
        />
      </div>
    );
  return (
    <div className="space-y-4" data-testid="moderation">
      <GlassPanel level="subtle" className="space-y-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
            <ShieldCheck className="size-5 text-accent" /> Moderación
          </h1>
          <p className="mt-0.5 text-[12.5px] text-muted">
            Denuncias pendientes, primero la seguridad de menores y las estafas.
            Cada decisión queda registrada y se puede deshacer.
          </p>
        </div>
        <Segmented
          value={tab}
          onChange={setTab}
          size="sm"
          options={[
            { value: "queue", label: "Pendientes" },
            { value: "log", label: "Historial" },
          ]}
        />
      </GlassPanel>
      {tab === "queue" ? <Queue /> : <HistoryList />}
    </div>
  );
}
