"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarPlus, CheckCircle2, Clock3, ImagePlus, Lock, Pencil, Repeat2, Trash2, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import {
  AREAS,
  MAX_FILES,
  claimPictures,
  decideClaim,
  deleteEvent,
  loadAdmin,
  refreshEvents,
  saveEvent,
  sendClaim,
  useDone,
  useEventPages,
  useEvents,
  type AdminEvent,
  type Claim,
  type EventArea,
  type IgluEvent,
  type PendingClaim,
} from "@/lib/iglu/events";
import { addMonths, monthEnd, monthOf, monthStart } from "@/lib/progress/pins";
import { useToday } from "@/lib/store/hooks";
import { addDaysKey, formatDayKey } from "@/lib/time";
import type { ISODate } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { GlassPanel } from "@/components/ui/panel";
import { cn } from "@/lib/utils";

const day = (d: ISODate) => formatDayKey(d, { day: "numeric", month: "long" });
const range = (e: { starts: ISODate; ends: ISODate }) => (monthOf(e.starts) === monthOf(e.ends) ? `del ${Number(e.starts.slice(8))} al ${day(e.ends)}` : `del ${day(e.starts)} al ${day(e.ends)}`);
const amount = (n: number, area: EventArea) => `${n} ${AREAS[area].unit[n === 1 ? 0 : 1]}`;

/** A red neon light on the pages of `hrefs` that have an event to do. */
export function EventDot({ hrefs, className }: { hrefs: string[]; className?: string }) {
  const pages = useEventPages();
  if (!hrefs.some((h) => pages.has(h))) return null;
  return <span role="img" aria-label="Hay un evento" title="Hay un evento" data-testid="event-dot" className={cn("neon-dot", className)} />;
}

/** The events of a section: how much is done and, once reached, the request with the screenshots. */
export function EventCards({ area, className }: { area: EventArea; className?: string }) {
  const events = useEvents().filter((e) => e.event.area === area);
  // the team may have answered since the last time
  useEffect(() => void refreshEvents(), []);
  return events.map((e) => <EventCard key={e.event.id} {...e} className={className} />);
}

function EventCard({ event, claim, phase, className }: { event: IgluEvent; claim: Claim | null; phase: "soon" | "on" | "over"; className?: string }) {
  const [open, setOpen] = useState(false);
  const done = useDone(event);
  const n = Math.min(done, event.target);
  const reached = done >= event.target;
  if (phase === "over" && !reached && !claim) return null;
  const dayCount = `${event.target} ${event.target === 1 ? "día" : "días"}`;
  const what = { gym: `Registra ${amount(event.target, "gym")}`, trading: `Registra tu operación al menos ${dayCount}`, station: `Añade algo nuevo a tus pizarras o blocs al menos ${dayCount}` }[event.area];
  const text =
    claim?.status === "approved"
      ? "Evento cumplido. Tu semana de Iglu Member ya se activó."
      : claim?.status === "pending"
        ? "Recibimos tus capturas. El equipo las revisa antes de activar tu semana."
        : claim?.status === "rejected"
          ? `No pudimos aprobarlo${claim.note ? `: ${claim.note}` : ""}. Puedes enviar otras capturas.`
          : reached
            ? "Llegaste a la meta. Envía las capturas para que el equipo active tu semana."
            : `${phase === "soon" ? `Empieza el ${day(event.starts)}. ` : ""}${what} ${range(event)} y gana una semana de Iglu Member.`;
  return (
    <GlassPanel className={cn("relative overflow-hidden", className)} data-testid="event">
      <div className="pointer-events-none absolute -top-20 -right-10 size-60 rounded-full bg-[rgb(246_196_70/0.16)] blur-3xl" aria-hidden />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-[rgb(246_196_70/0.35)] bg-[rgb(246_196_70/0.12)] text-[rgb(246_196_70)]">
          {claim?.status === "approved" ? <CheckCircle2 /> : claim?.status === "pending" ? <Clock3 /> : <Trophy />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[rgb(246_196_70)] uppercase">Evento</p>
          <h2 className="font-display text-lg font-semibold tracking-tight">{event.name}</h2>
          <p className="mt-0.5 text-sm">{text}</p>
          {event.area === "station" && phase !== "over" && !reached && <p className="mt-0.5 text-xs text-muted">Un día cuenta con 75 letras, o con una imagen, un dibujo, un enlace o un vídeo.</p>}
          <div className="mt-3 flex items-center gap-3">
            <div className="flex flex-1 gap-1" role="progressbar" aria-label={`Avance de ${event.name}`} aria-valuenow={n} aria-valuemin={0} aria-valuemax={event.target}>
              {event.target <= 31 ? (
                Array.from({ length: event.target }, (_, i) => <span key={i} className={cn("h-2 flex-1 rounded-full", i < n ? "bg-[rgb(246_196_70)]" : "bg-white/10")} />)
              ) : (
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                  <span className="block h-full rounded-full bg-[rgb(246_196_70)]" style={{ width: `${(n / event.target) * 100}%` }} />
                </span>
              )}
            </div>
            <span className="text-xs font-semibold tabular-nums">
              {n}/{event.target}
            </span>
          </div>
        </div>
        {reached && (!claim || claim.status === "rejected") && (
          <Button variant="primary" onClick={() => setOpen(true)}>
            Pedir mi semana
          </Button>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && <SendDialog event={event} onSent={() => setOpen(false)} />}
      </Dialog>
    </GlassPanel>
  );
}

function SendDialog({ event, onSent }: { event: IgluEvent; onSent: () => void }) {
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const live = useRef(files);
  useEffect(() => {
    live.current = files;
  }, [files]);
  useEffect(() => () => live.current.forEach((f) => URL.revokeObjectURL(f.url)), []);
  const send = async () => {
    setBusy(true);
    try {
      await sendClaim(event.id, files.map((f) => f.file));
      toast.success("Capturas enviadas", { description: "Te avisaremos aquí cuando el equipo las revise." });
      onSent();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <DialogContent title="Pide tu semana de Iglu Member" description={`Envía capturas donde se vean tus ${event.target} ${AREAS[event.area].unit[1]} de ${event.name}.`}>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {files.map((f, i) => (
          <div key={f.url} className="relative aspect-[3/4] overflow-hidden rounded-xl border border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={f.url} alt={`Captura ${i + 1}`} className="size-full object-cover" />
            <button
              type="button"
              aria-label={`Quitar captura ${i + 1}`}
              onClick={() => {
                URL.revokeObjectURL(f.url);
                setFiles((x) => x.filter((y) => y !== f));
              }}
              className="absolute top-1 right-1 grid size-7 place-items-center rounded-full bg-black/60 text-white"
            >
              <X className="size-4" />
            </button>
          </div>
        ))}
        {files.length < MAX_FILES && (
          <button type="button" onClick={() => input.current?.click()} className="grid aspect-[3/4] place-items-center rounded-xl border border-dashed border-white/20 text-center text-xs text-muted hover:border-accent/50 hover:text-fg">
            <span>
              <ImagePlus className="mx-auto mb-1.5 size-5" /> Añadir
            </span>
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        data-testid="event-files"
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])].map((file) => ({ file, url: URL.createObjectURL(file) }));
          setFiles((x) => [...x, ...picked.slice(0, MAX_FILES - x.length)]);
          e.target.value = "";
        }}
      />
      <p className="mt-4 flex gap-2 text-xs text-muted">
        <Lock className="size-4 shrink-0" /> Solo las verá el equipo fundador, junto con cuántos {AREAS[event.area].unit[1]} registraste en esas fechas. Se borran después de revisarlas.
      </p>
      <Button variant="primary" className="mt-4 w-full" disabled={!files.length || busy} onClick={() => void send()}>
        {busy ? "Enviando…" : "Enviar capturas"}
      </Button>
    </DialogContent>
  );
}

type Draft = { id: string | null; area: EventArea; name: string; starts: ISODate; ends: ISODate; target: string };
/** The same event again, after the last one of its section: a whole month becomes the next month. */
function again(e: AdminEvent, all: AdminEvent[], today: ISODate): Draft {
  const last = all.filter((x) => x.area === e.area).reduce((m, x) => (x.ends > m ? x.ends : m), addDaysKey(today, -1));
  const month = monthOf(e.starts);
  if (e.starts === monthStart(month) && e.ends === monthEnd(month)) {
    const free = addDaysKey(last, 1);
    const next = free === monthStart(monthOf(free)) ? monthOf(free) : addMonths(monthOf(free), 1);
    return { id: null, area: e.area, name: e.name, starts: monthStart(next), ends: monthEnd(next), target: String(e.target) };
  }
  let length = 0;
  while (addDaysKey(e.starts, length) < e.ends) length++;
  const starts = addDaysKey(last, 1);
  return { id: null, area: e.area, name: e.name, starts, ends: addDaysKey(starts, length), target: String(e.target) };
}

/** In the administration panel: makes, repeats and changes events, and answers who asks for the prize. */
export function EventsPanel({ nameOf, onChange }: { nameOf: (id: string) => string; onChange: () => void }) {
  const today = useToday();
  const [data, setData] = useState<{ events: AdminEvent[]; pending: PendingClaim[] } | null>(null);
  const [turn, setTurn] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [gone, setGone] = useState<AdminEvent | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let left = false;
    loadAdmin().then(
      (d) => !left && setData(d),
      () => {},
    );
    return () => {
      left = true;
    };
  }, [turn]);
  if (!data || !today) return null;
  const reload = () => setTurn((n) => n + 1);
  const remove = async () => {
    if (!gone) return;
    setBusy(true);
    try {
      await deleteEvent(gone.id);
      toast.success("Evento quitado");
      setGone(null);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Reviews
        rows={data.pending}
        events={data.events}
        nameOf={nameOf}
        onDecided={(ok) => {
          reload();
          if (ok) onChange();
        }}
      />
      <GlassPanel className="mb-4" data-testid="events-panel">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Trophy className="size-4 text-[rgb(246_196_70)]" /> Eventos
          </h2>
          <Button size="sm" variant="primary" onClick={() => setDraft({ id: null, area: "gym", name: "", starts: today, ends: addDaysKey(today, 29), target: "10" })}>
            <CalendarPlus /> Nuevo evento
          </Button>
        </div>
        <ul className="mt-3 divide-y divide-white/6">
          {data.events.map((e) => {
            const state = today < e.starts ? "Próximo" : today > e.ends ? "Terminado" : "Activo";
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 last:pb-0" data-testid="event-row">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <span className="truncate">{e.name}</span>
                    <span className={cn("shrink-0 rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium", state === "Activo" ? "border-emerald/40 bg-emerald/12 text-emerald" : "border-white/10 text-muted")}>{state}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {AREAS[e.area].section}: {amount(e.target, e.area)}, {range(e)} de {e.ends.slice(0, 4)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{e.claims ? `${e.claims === 1 ? "1 persona envió" : `${e.claims} personas enviaron`} capturas, ${e.approved} ${e.approved === 1 ? "aprobada" : "aprobadas"}` : "Nadie ha enviado capturas todavía"}</p>
                </div>
                <div className="flex gap-1">
                  <Button size="sm" variant="glass" onClick={() => setDraft(again(e, data.events, today))}>
                    <Repeat2 /> Repetir
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label={`Editar ${e.name}`} onClick={() => setDraft({ id: e.id, area: e.area, name: e.name, starts: e.starts, ends: e.ends, target: String(e.target) })}>
                    <Pencil />
                  </Button>
                  {!e.claims && (
                    <Button size="icon-sm" variant="ghost" aria-label={`Quitar ${e.name}`} onClick={() => setGone(e)}>
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
          {!data.events.length && <li className="py-3 text-sm text-muted">Todavía no hay eventos.</li>}
        </ul>
      </GlassPanel>
      <Dialog open={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        {draft && (
          <EventForm
            draft={draft}
            locked={!!data.events.find((e) => e.id === draft.id)?.claims}
            onSaved={() => {
              setDraft(null);
              reload();
            }}
          />
        )}
      </Dialog>
      <Dialog open={!!gone} onOpenChange={(o) => !o && !busy && setGone(null)}>
        {gone && (
          <DialogContent title="Quitar evento">
            <p className="text-sm">
              <strong>{gone.name}</strong> dejará de aparecer en {AREAS[gone.area].section} para todos.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => setGone(null)}>
                Cancelar
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void remove()}>
                Quitar
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

/** `locked`: someone already sent screenshots, so what it asks for does not change. */
function EventForm({ draft, locked, onSaved }: { draft: Draft; locked: boolean; onSaved: () => void }) {
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<Draft>) => setD((v) => ({ ...v, ...x }));
  const target = Number(d.target);
  const days = d.starts && d.ends && d.starts <= d.ends;
  const ok = d.name.trim().length >= 3 && days && Number.isInteger(target) && target >= 1 && target <= 100;
  const save = async () => {
    setBusy(true);
    try {
      await saveEvent({ id: d.id, area: d.area, name: d.name, starts: d.starts, ends: d.ends, target });
      toast.success(d.id ? "Evento cambiado" : "Evento creado", { description: d.id ? undefined : `Se anuncia en ${AREAS[d.area].section} una semana antes de empezar.` });
      onSaved();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <DialogContent title={d.id ? "Editar evento" : "Nuevo evento"} description="Quien llega a la meta envía capturas y, si las apruebas, gana una semana de Iglu Member.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok && !busy) void save();
        }}
      >
        <Field label="Nombre">
          <Input value={d.name} maxLength={40} onChange={(e) => set({ name: e.target.value })} placeholder="Welcome 2027" />
        </Field>
        <Field label="Sección">
          <Select value={d.area} disabled={locked} onChange={(e) => set({ area: e.target.value as EventArea })}>
            {(Object.keys(AREAS) as EventArea[]).map((a) => (
              <option key={a} value={a}>
                {AREAS[a].section}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Desde">
            <Input type="date" value={d.starts} disabled={locked} onChange={(e) => set({ starts: e.target.value })} />
          </Field>
          <Field label="Hasta">
            <Input type="date" value={d.ends} min={d.starts} onChange={(e) => set({ ends: e.target.value })} />
          </Field>
        </div>
        <Field label={AREAS[d.area].goal} hint={locked ? "Ya hay personas que enviaron capturas: solo cambian el nombre y la fecha final." : undefined}>
          <Input inputMode="numeric" value={d.target} disabled={locked} onChange={(e) => set({ target: e.target.value.replace(/\D/g, "").slice(0, 3) })} />
        </Field>
        {d.starts && d.ends && !days && <p className="text-xs text-danger">La fecha final tiene que ser después de la inicial.</p>}
        <Button type="submit" variant="primary" className="w-full" disabled={!ok || busy}>
          {busy ? "Guardando…" : d.id ? "Guardar cambios" : "Crear evento"}
        </Button>
      </form>
    </DialogContent>
  );
}

function Reviews({ rows, events, nameOf, onDecided }: { rows: PendingClaim[]; events: AdminEvent[]; nameOf: (id: string) => string; onDecided: (ok: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Record<string, string>>({});
  if (!rows.length) return null;
  const decide = async (row: PendingClaim, key: string, ok: boolean) => {
    setBusy(true);
    try {
      await decideClaim(row, ok, (note[key] ?? "").trim());
      toast.success(ok ? `${nameOf(row.user_id)} tiene una semana de Iglu Member` : "Solicitud rechazada");
      onDecided(ok);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <GlassPanel className="mb-4" data-testid="event-reviews">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Trophy className="size-4 text-[rgb(246_196_70)]" /> {rows.length === 1 ? "1 solicitud de premio" : `${rows.length} solicitudes de premio`}
      </h2>
      <ul className="mt-3 divide-y divide-white/6">
        {rows.map((r) => {
          const e = events.find((x) => x.id === r.event);
          if (!e) return null;
          const key = `${r.event} ${r.user_id}`;
          return (
            <li key={key} className="py-4 last:pb-0">
              <p className="text-sm font-semibold">
                {nameOf(r.user_id)} <span className="font-normal text-muted">en {e.name}</span>
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {e.area === "gym"
                  ? `${amount(r.done, "gym")} en ${r.days} ${r.days === 1 ? "día" : "días"}. ${r.noted} se registraron el mismo día o el siguiente.`
                  : e.area === "station"
                    ? `${amount(r.done, "station")}, con contenido nuevo en ${r.noted} ${r.noted === 1 ? "pizarra o bloc" : "pizarras o blocs"}.`
                    : `${amount(r.done, "trading")}. En ${r.noted} anotó si salió TP, SL o BE.`}
                {r.member ? " Ya es Iglu Member." : ""}
              </p>
              {r.days < r.done && r.days < e.target && <p className="mt-1 text-xs text-orange">Revisa bien: hay varios entrenos con la misma fecha.</p>}
              {r.done < e.target && <p className="mt-1 text-xs text-orange">Revisa bien: ahora tiene menos de {e.target}.</p>}
              <Pictures files={r.files} name={nameOf(r.user_id)} />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Input value={note[key] ?? ""} maxLength={300} onChange={(ev) => setNote((n) => ({ ...n, [key]: ev.target.value }))} placeholder="Motivo, si la rechazas" aria-label={`Motivo para ${nameOf(r.user_id)}`} className="min-w-44 flex-1" />
                <Button variant="ghost" disabled={busy} onClick={() => void decide(r, key, false)}>
                  Rechazar
                </Button>
                <Button variant="primary" disabled={busy} onClick={() => void decide(r, key, true)}>
                  Dar 1 semana
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </GlassPanel>
  );
}

function Pictures({ files, name }: { files: string[]; name: string }) {
  const [urls, setUrls] = useState<string[] | null>(null);
  const key = files.join();
  useEffect(() => {
    let left = false;
    claimPictures(key ? key.split(",") : []).then(
      (u) => !left && setUrls(u),
      () => !left && setUrls([]),
    );
    return () => {
      left = true;
    };
  }, [key]);
  return (
    <div className="scrollbar-thin mt-3 flex min-h-10 gap-2 overflow-x-auto pb-1">
      {urls?.map((src, i) => (
        <a key={src} href={src} target="_blank" rel="noreferrer" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={`Captura ${i + 1} de ${name}`} className="h-40 rounded-xl border border-white/10 object-cover" />
        </a>
      ))}
      {urls && !urls.length && <p className="text-xs text-muted">No se pudieron abrir las capturas.</p>}
    </div>
  );
}
