"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  CalendarPlus,
  Check,
  Loader2,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Menu } from "@/components/ui/menu";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import {
  type CommunityEvent,
  type CommunityState,
  can,
  useCommunityEvents,
  useEventActions,
} from "@/lib/social/communities";
import { socialErrorMessage } from "@/lib/social/errors";
import { cn } from "@/lib/utils";

/** `datetime-local` value in the viewer's time zone. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function when(e: CommunityEvent) {
  const s = new Date(e.starts_at);
  const date = s.toLocaleDateString("es-ES", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const t = (d: Date) =>
    d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  if (!e.ends_at) return `${date} · ${t(s)}`;
  const end = new Date(e.ends_at);
  return s.toDateString() === end.toDateString()
    ? `${date} · ${t(s)}–${t(end)}`
    : `${date} ${t(s)} – ${end.toLocaleDateString("es-ES", { day: "numeric", month: "short" })} ${t(end)}`;
}

function EventCard({
  e,
  going,
  past,
  manage,
  member,
  onEdit,
  onDelete,
  onRsvp,
  busy,
}: {
  e: CommunityEvent;
  going: boolean;
  past: boolean;
  manage: boolean;
  member: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onRsvp: () => void;
  busy: boolean;
}) {
  const s = new Date(e.starts_at);
  return (
    <li
      className={cn(
        "glass-inset flex gap-3 rounded-2xl p-3",
        past && "opacity-70",
      )}
      data-testid="event-card"
    >
      <div className="grid w-12 shrink-0 place-items-center rounded-xl border border-white/8 bg-white/[0.03] py-1.5 text-center">
        <span className="text-[10px] font-semibold text-accent uppercase">
          {s.toLocaleDateString("es-ES", { month: "short" })}
        </span>
        <span className="font-display text-lg leading-none font-semibold">
          {s.getDate()}
        </span>
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start gap-2">
          <p
            className="flex-1 text-[14px] font-semibold"
            data-testid="event-title"
          >
            {e.title}
          </p>
          {manage ? (
            <Menu
              buttonClassName="size-7"
              items={[
                {
                  label: "Editar evento",
                  icon: <Pencil />,
                  hidden: past,
                  onSelect: onEdit,
                },
                {
                  label: "Eliminar evento",
                  icon: <Trash2 />,
                  danger: true,
                  onSelect: onDelete,
                  testId: "event-delete",
                },
              ]}
            />
          ) : null}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px] text-muted">
          <span className="inline-flex items-center gap-1">
            <CalendarDays className="size-3.5" /> {when(e)}
          </span>
          {e.location ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="size-3.5 shrink-0" />{" "}
              <span className="truncate">{e.location}</span>
            </span>
          ) : null}
        </p>
        {e.description ? (
          <p className="text-[12.5px] whitespace-pre-wrap text-fg/80">
            {e.description}
          </p>
        ) : null}
        <div className="flex items-center justify-between pt-1">
          <span className="text-[11.5px] text-muted" data-testid="event-going">
            {e.going_count} {e.going_count === 1 ? "asistente" : "asistentes"}
          </span>
          {!past && member ? (
            <Button
              size="sm"
              variant={going ? "outline" : "primary"}
              onClick={onRsvp}
              disabled={busy}
              aria-pressed={going}
              data-testid="event-rsvp"
            >
              {going ? <Check /> : null}
              {going ? "Asistiré" : "Apuntarme"}
            </Button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export function EventsTab({ state }: { state: CommunityState }) {
  const { userId } = useSocial();
  const { community, me, myRole } = state;
  const member = me?.status === "active";
  const manage = can(me, myRole, "manage_events");
  const q = useCommunityEvents(community.id, userId);
  const { save, remove, rsvp } = useEventActions(community.id);
  const [editing, setEditing] = useState<CommunityEvent | "new" | null>(null);
  const [deleting, setDeleting] = useState<CommunityEvent | null>(null);
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));

  const card = (e: CommunityEvent, past: boolean) => (
    <EventCard
      key={e.id}
      e={e}
      past={past}
      going={!!q.data?.going.has(e.id)}
      manage={manage}
      member={member}
      busy={rsvp.isPending}
      onEdit={() => setEditing(e)}
      onDelete={() => setDeleting(e)}
      onRsvp={() =>
        rsvp.mutate(
          { id: e.id, going: !q.data?.going.has(e.id), userId },
          { onError: fail },
        )
      }
    />
  );

  return (
    <div className="glass space-y-4 !rounded-3xl p-4" data-testid="events-tab">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-semibold">
          Próximos eventos
        </h2>
        {manage ? (
          <Button
            size="sm"
            variant="primary"
            onClick={() => setEditing("new")}
            data-testid="event-new"
          >
            <CalendarPlus /> Nuevo evento
          </Button>
        ) : null}
      </div>
      {q.isPending ? (
        <div className="space-y-2">
          <Skeleton className="h-24 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : q.isError ? (
        <ErrorState
          message={socialErrorMessage(q.error)}
          onRetry={() => void q.refetch()}
        />
      ) : (
        <>
          {q.data.upcoming.length ? (
            <ul className="space-y-2" data-testid="events-upcoming">
              {q.data.upcoming.map((e) => card(e, false))}
            </ul>
          ) : (
            <EmptyState
              compact
              icon={<CalendarDays />}
              title="No hay eventos programados"
              description={
                manage
                  ? "Organiza una sesión de estudio, un repaso semanal o una charla."
                  : "Cuando el equipo programe uno, aparecerá aquí."
              }
            />
          )}
          {q.data.past.length ? (
            <details className="group">
              <summary className="cursor-pointer text-[12.5px] font-medium text-muted hover:text-fg">
                Eventos pasados ({q.data.past.length})
              </summary>
              <ul className="mt-2 space-y-2">
                {q.data.past.map((e) => card(e, true))}
              </ul>
            </details>
          ) : null}
        </>
      )}
      {editing ? (
        <EventDialog
          event={editing === "new" ? undefined : editing}
          busy={save.isPending}
          onClose={() => setEditing(null)}
          onSave={(input) =>
            save.mutate(
              { ...input, id: editing === "new" ? undefined : editing.id },
              {
                onSuccess: () => {
                  toast.success(
                    editing === "new"
                      ? "Evento creado. Avisamos a los miembros."
                      : "Evento actualizado",
                  );
                  setEditing(null);
                },
                onError: fail,
              },
            )
          }
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="¿Eliminar este evento?"
        description="Desaparecerá para todos los miembros."
        confirmLabel="Eliminar"
        danger
        onConfirm={() =>
          deleting && remove.mutate(deleting.id, { onError: fail })
        }
      />
    </div>
  );
}

function EventDialog({
  event,
  busy,
  onClose,
  onSave,
}: {
  event?: CommunityEvent;
  busy: boolean;
  onClose: () => void;
  onSave: (e: {
    title: string;
    description: string;
    location: string;
    starts_at: string;
    ends_at: string | null;
  }) => void;
}) {
  const [title, setTitle] = useState(event?.title ?? "");
  const [description, setDescription] = useState(event?.description ?? "");
  const [location, setLocation] = useState(event?.location ?? "");
  const [start, setStart] = useState(
    event ? toLocalInput(event.starts_at) : "",
  );
  const [end, setEnd] = useState(
    event?.ends_at ? toLocalInput(event.ends_at) : "",
  );
  const [now] = useState(Date.now);
  const startMs = start ? new Date(start).getTime() : NaN;
  const endMs = end ? new Date(end).getTime() : NaN;
  const error =
    title.trim().length < 3
      ? "El título necesita al menos 3 caracteres."
      : !start
        ? "Elige cuándo empieza."
        : startMs < now - 60_000
          ? "El evento no puede empezar en el pasado."
          : end && endMs <= startMs
            ? "El final tiene que ser posterior al inicio."
            : null;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        title={event ? "Editar evento" : "Nuevo evento"}
        className="max-w-md"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (error) return;
            onSave({
              title: title.trim(),
              description: description.trim(),
              location: location.trim(),
              starts_at: new Date(start).toISOString(),
              ends_at: end ? new Date(end).toISOString() : null,
            });
          }}
          data-testid="event-form"
        >
          <Field label="Título">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              data-testid="event-title-input"
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Empieza">
              <Input
                type="datetime-local"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                data-testid="event-start"
              />
            </Field>
            <Field label="Termina (opcional)">
              <Input
                type="datetime-local"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </Field>
          </div>
          <Field
            label="Dónde (opcional)"
            hint="Un canal, una sala en directo o un enlace de videollamada."
          >
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={200}
            />
          </Field>
          <Field label="Descripción (opcional)">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={1000}
              rows={3}
            />
          </Field>
          {error && (title || start) ? (
            <p className="text-[12px] text-danger">{error}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={!!error || busy}
              data-testid="event-save"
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
