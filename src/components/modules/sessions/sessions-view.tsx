"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Brain, CheckCheck, ChevronLeft, ChevronRight, Clock3, Pencil, Plus, Trash2, Sparkles, BellRing } from "lucide-react";
import { toast } from "sonner";
import { allow } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useLoggedSessions, useNow } from "@/lib/store/hooks";
import { addDaysKey, convertSchedule, dayKey, formatDayKey, formatCountdown, formatTime, sessionState, WEEKDAYS_SHORT, occurrenceOn, zoneCity } from "@/lib/time";
import { FEELINGS, doneSessions, entryOf, mentalState, rulesKept, type DoneSession } from "@/lib/sessions/log";
import { SESSION_PRESETS } from "@/lib/presets";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState, GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { ProgressRing } from "@/components/ui/progress-ring";
import { CheckButton } from "@/components/ui/checkbox";
import { ACCENT_RGB } from "@/components/ui/badge";
import { SessionForm, emptySession, type SessionDraft } from "./session-form";
import { cn } from "@/lib/utils";
import type { ISODate, TradingSession } from "@/types/domain";
import { TZDate } from "@date-fns/tz";

function Timeline({ sessions, tz, now }: { sessions: TradingSession[]; tz: string; now: Date }) {
  const local = new TZDate(now.getTime(), tz);
  const dayStart = new TZDate(local.getFullYear(), local.getMonth(), local.getDate(), 0, 0, 0, tz).getTime();
  const dayEnd = new TZDate(local.getFullYear(), local.getMonth(), local.getDate() + 1, 0, 0, 0, tz).getTime();
  const span = dayEnd - dayStart;
  const pos = (t: number) => ((Math.min(Math.max(t, dayStart), dayEnd) - dayStart) / span) * 100;

  const bars = sessions.flatMap((s) => {
    const m = new TZDate(now.getTime(), s.timezone);
    const out: { s: TradingSession; a: number; b: number }[] = [];
    for (let i = -1; i <= 1; i++) {
      const p = new TZDate(m.getFullYear(), m.getMonth(), m.getDate() + i, 12, 0, 0, s.timezone);
      if (!s.days.includes(p.getDay())) continue;
      const o = occurrenceOn(s, p.getFullYear(), p.getMonth(), p.getDate());
      if (o.end.getTime() > dayStart && o.start.getTime() < dayEnd) out.push({ s, a: pos(o.start.getTime()), b: pos(o.end.getTime()) });
    }
    return out;
  });

  return (
    <GlassPanel className="mb-6 overflow-hidden">
      <PanelHeader title="Línea de tiempo de hoy" subtitle={`En tu zona: ${tz.replace(/_/g, " ")}`} icon={<Clock3 />} />
      <div className="flex gap-3">
        <div className="w-20 shrink-0 space-y-2 sm:w-28">
          {sessions.map((s) => (
            <p key={s.id} className="flex h-6 items-center truncate text-xs text-muted">
              {s.name}
            </p>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="space-y-2">
            {sessions.map((s) => {
              const color = `rgb(${ACCENT_RGB[s.color]})`;
              return (
                <div key={s.id} className="relative h-6 rounded-lg bg-white/[0.03]">
                  {bars
                    .filter((x) => x.s.id === s.id)
                    .map((x, i) => (
                      <motion.div
                        key={i}
                        initial={{ scaleX: 0 }}
                        animate={{ scaleX: 1 }}
                        transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
                        className="absolute inset-y-1 origin-left rounded-md"
                        style={{ left: `${x.a}%`, width: `${Math.max(0.6, x.b - x.a)}%`, background: `linear-gradient(90deg, ${color}, color-mix(in srgb, ${color} 45%, transparent))`, boxShadow: `0 0 14px -2px ${color}` }}
                      />
                    ))}
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute -top-1.5 bottom-5 w-px bg-fg/80 shadow-[0_0_8px_white]" style={{ left: `${pos(now.getTime())}%` }}>
            <span className="absolute -top-1 -left-[3px] size-[7px] rounded-full bg-fg" />
          </div>
          <div className="mt-2 flex justify-between font-mono text-[10px] text-muted">
            {[0, 6, 12, 18, 24].map((h) => (
              <span key={h}>{String(h).padStart(2, "0")}h</span>
            ))}
          </div>
        </div>
      </div>
    </GlassPanel>
  );
}

const daysBetween = (a: ISODate, b: ISODate) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** State of mind over every session done. */
function MentalPanel({ done }: { done: DoneSession[] }) {
  const mental = mentalState(done);
  return (
    <GlassPanel className="mb-6" data-testid="mental">
      <div className="flex items-center gap-5">
        <ProgressRing value={(mental?.value ?? 0) / 100} size={84} stroke={7}>
          <span className="font-display text-lg font-semibold tabular-nums">{mental ? `${mental.value}%` : "—"}</span>
        </ProgressRing>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Brain className="size-4.5 text-accent" /> {mental?.label ?? "Estado mental"}
          </h2>
          <p className="mt-0.5 text-sm text-muted">{mental ? `${done.length === 1 ? "1 sesión realizada" : `${done.length} sesiones realizadas`} en total` : "Marca una sesión como realizada y elige cómo te sentiste."}</p>
          {mental && (
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
              {FEELINGS.map((f) => {
                const n = done.filter((x) => x.feeling === f.id).length;
                return n ? (
                  <li key={f.id} className="flex items-center gap-1.5">
                    <span className="size-1.5 rounded-full" style={{ background: `rgb(${f.color})` }} />
                    {f.label} <span className="font-semibold text-fg tabular-nums">{n}</span>
                  </li>
                ) : null;
              })}
            </ul>
          )}
        </div>
      </div>
    </GlassPanel>
  );
}

const FEW = 6;

function DoneList({ done, onPick }: { done: DoneSession[]; onPick: (x: DoneSession) => void }) {
  const [all, setAll] = useState(false);
  return (
    <GlassPanel className="mt-6" data-testid="done-sessions">
      <PanelHeader title="Sesiones realizadas" icon={<CheckCheck />} subtitle="Toca una para ver o cambiar ese día" />
      <ul className="divide-y divide-white/6">
        {(all ? done : done.slice(0, FEW)).map((x) => {
          const f = FEELINGS.find((y) => y.id === x.feeling);
          const body = (
            <>
              <span className="size-2 shrink-0 rounded-full" style={{ background: `rgb(${ACCENT_RGB[x.session.color]})` }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{x.session.name}</span>
                <span className="block text-xs text-muted first-letter:uppercase">{formatDayKey(x.day, { weekday: "long", day: "numeric", month: "short", year: "numeric" })}</span>
              </span>
              <span className="text-right text-xs">
                <span className="block" style={f && { color: `rgb(${f.color})` }}>
                  {f?.label ?? "Sin sentimiento"}
                </span>
                {x.session.checklist.length > 0 && (
                  <span className="block text-muted tabular-nums">
                    {rulesKept(x.session, x.day)} de {x.session.checklist.length} reglas
                  </span>
                )}
              </span>
            </>
          );
          return (
            <li key={`${x.session.id}-${x.day}`}>
              {x.session.deletedAt ? (
                <div className="flex items-center gap-3 py-2.5">{body}</div>
              ) : (
                <button type="button" onClick={() => onPick(x)} className="flex w-full items-center gap-3 rounded-lg py-2.5 text-left hover:bg-white/[0.03]">
                  {body}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {done.length > FEW && (
        <Button size="sm" className="mt-3" onClick={() => setAll((v) => !v)}>
          {all ? "Ver menos" : `Ver las ${done.length}`}
        </Button>
      )}
    </GlassPanel>
  );
}

export function SessionsView() {
  const hydrated = useHydrated();
  const sessions = useCollection("sessions").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const tz = useAppStore((s) => s.settings.timezone);
  const { create, update, remove, restore, toggleSessionItem, logSession } = useAppStore.getState();
  const now = useNow(1000);
  const logged = useLoggedSessions();
  const doneList = useMemo(() => doneSessions(logged), [logged]);
  // 0 = today, in each market's own day; negative = a past day
  const [offset, setOffset] = useState(0);
  const [editing, setEditing] = useState<TradingSession | null>(null);
  const [creating, setCreating] = useState(false);

  if (!hydrated) return <PageSkeleton />;

  const save = (d: SessionDraft) => {
    if (editing) {
      update("sessions", editing.id, d);
      toast.success("Sesión actualizada");
    } else {
      create("sessions", { ...d, checklistDone: {}, enabled: true });
      toast.success("Sesión creada");
    }
    setEditing(null);
    setCreating(false);
  };

  const existingNames = new Set(sessions.map((s) => s.name));
  const presets = SESSION_PRESETS.filter((p) => !existingNames.has(p.name));

  return (
    <div>
      <PageHeader
        eyebrow="Session Planner"
        title="Tus sesiones de mercado"
        description="Horarios en la zona del mercado, convertidos a tu hora con horario de verano incluido."
        actions={
          <Button variant="primary" onClick={() => allow("markets") && setCreating(true)}>
            <Plus /> Nueva sesión
          </Button>
        }
      />

      {now && sessions.some((s) => s.enabled) && <Timeline sessions={sessions.filter((s) => s.enabled)} tz={tz} now={now} />}

      {presets.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <span className="mr-1 flex items-center gap-1.5 text-xs text-muted">
            <Sparkles className="size-3.5 text-accent" /> Plantillas, en tu hora:
          </span>
          {presets.map((p) => {
            const own = now ? convertSchedule(p, p.timezone, tz, now) : p;
            return (
              <button
                key={p.name}
                onClick={() => {
                  if (!allow("markets")) return;
                  create("sessions", { ...p, checklist: [], checklistDone: {}, reminderMinutes: 15, enabled: true });
                  toast.success(`${p.name} añadida`);
                }}
                className="glass inline-flex h-8 items-center gap-2 !rounded-full px-3.5 text-xs hover:border-accent/40"
              >
                <span className="size-1.5 rounded-full" style={{ background: `rgb(${ACCENT_RGB[p.color]})` }} />
                {p.name} · {own.start}–{own.end}
              </button>
            );
          })}
        </div>
      )}

      {(sessions.length > 0 || doneList.length > 0) && <MentalPanel done={doneList} />}

      {now && sessions.length > 0 && (
        <div className="mb-3 flex items-center gap-2" id="session-day">
          <Button size="icon-sm" variant="glass" aria-label="Día anterior" onClick={() => setOffset((o) => o - 1)}>
            <ChevronLeft />
          </Button>
          <p className="min-w-40 text-center text-sm font-medium first-letter:uppercase" aria-live="polite" data-testid="session-day">
            {offset === 0 ? "Hoy, " : ""}
            {formatDayKey(addDaysKey(dayKey(now, tz), offset), { weekday: offset ? "long" : undefined, day: "numeric", month: "long" })}
          </p>
          <Button size="icon-sm" variant="glass" aria-label="Día siguiente" disabled={offset >= 0} onClick={() => setOffset((o) => o + 1)}>
            <ChevronRight />
          </Button>
          {offset !== 0 && (
            <Button size="sm" variant="glass" onClick={() => setOffset(0)}>
              Hoy
            </Button>
          )}
        </div>
      )}

      {!sessions.length ? (
        <GlassPanel>
          <EmptyState
            icon={<Clock3 />}
            title="Sin sesiones todavía"
            description="Crea una sesión personalizada o añade una plantilla de mercado para empezar."
            action={
              <Button variant="primary" size="sm" onClick={() => allow("markets") && setCreating(true)}>
                <Plus /> Crear sesión
              </Button>
            }
          />
        </GlassPanel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <AnimatePresence initial={false}>
            {sessions.map((s) => {
              const st = now ? sessionState(s, now) : { kind: "none" as const };
              const color = `rgb(${ACCENT_RGB[s.color]})`;
              const today = now ? addDaysKey(dayKey(now, s.timezone), offset) : "";
              const done = s.checklistDone[today] ?? [];
              const entry = entryOf(s, today);
              const occ = st.kind !== "none" ? st.occurrence : null;
              return (
                <motion.article layout key={s.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} className={cn("glass p-5", !s.enabled && "opacity-60")}>
                  {/* clipped to the card: on phones it made the page wider than the screen */}
                  <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
                    <div className="absolute -top-10 -right-10 size-40 rounded-full blur-3xl" style={{ background: color, opacity: st.kind === "open" ? 0.16 : 0.06 }} />
                  </div>
                  <header className="relative flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={cn("size-2 rounded-full", st.kind === "open" && "pulse-dot")} style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
                        <h2 className="font-display text-lg font-semibold">{s.name}</h2>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {zoneCity(s.timezone)}: {s.start}–{s.end} · {[1, 2, 3, 4, 5, 6, 0].filter((d) => s.days.includes(d)).map((d) => WEEKDAYS_SHORT[d]).join(" ")}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Switch checked={s.enabled} onCheckedChange={(v) => update("sessions", s.id, { enabled: v })} aria-label="Activa" />
                      <Button size="icon-sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(s)}>
                        <Pencil />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label="Eliminar"
                        onClick={() => {
                          remove("sessions", s.id);
                          toast("Sesión eliminada", { action: { label: "Deshacer", onClick: () => restore("sessions", s.id) } });
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </header>

                  <div className="relative mt-4 grid grid-cols-2 gap-3">
                    <div className="glass-inset rounded-xl p-3">
                      <p className="text-[11px] text-muted">{st.kind === "open" ? "Cierra en" : "Abre en"}</p>
                      <p className="mt-0.5 font-mono text-2xl font-semibold tabular-nums" style={{ color }}>
                        {st.kind === "open" ? formatCountdown(st.msLeft) : st.kind === "upcoming" ? formatCountdown(st.msUntil) : "—"}
                      </p>
                    </div>
                    <div className="glass-inset rounded-xl p-3">
                      <p className="text-[11px] text-muted">En tu hora</p>
                      <p className="mt-0.5 font-mono text-lg font-medium tabular-nums">{occ ? `${formatTime(occ.start, tz)}–${formatTime(occ.end, tz)}` : "—"}</p>
                      {s.reminderMinutes != null && (
                        <p className="mt-0.5 flex items-center gap-1 text-[10px] text-muted">
                          <BellRing className="size-3" /> aviso {s.reminderMinutes} min antes
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="relative mt-4">
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-medium text-muted">{offset ? "Reglas cumplidas" : "Checklist de hoy"}</p>
                      <span className="font-mono text-xs text-muted">
                        {rulesKept(s, today)}/{s.checklist.length}
                      </span>
                    </div>
                    {s.checklist.length === 0 ? (
                      <button onClick={() => setEditing(s)} className="w-full rounded-xl border border-dashed border-white/10 py-3 text-xs text-muted hover:border-accent/40 hover:text-accent">
                        + Añadir checklist pre-sesión
                      </button>
                    ) : (
                      <ul className="space-y-1">
                        {s.checklist.map((c) => {
                          const on = done.includes(c.id);
                          return (
                            <li key={c.id} className="flex items-center gap-3 rounded-lg px-1 py-1">
                              <CheckButton checked={on} onChange={() => toggleSessionItem(s.id, c.id, today)} label={c.text} />
                              <span className={cn("text-sm", on && "text-muted line-through")}>{c.text}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="relative mt-4 border-t border-white/6 pt-4">
                    <div className="flex items-center gap-3">
                      <CheckButton checked={entry.done} onChange={() => today && logSession(s.id, today, { done: !entry.done })} label={`${s.name} realizada`} />
                      <span className="text-sm font-medium">Sesión realizada</span>
                    </div>
                    {entry.done && (
                      <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label={`Cómo te sentiste en ${s.name}`}>
                        {FEELINGS.map((f) => {
                          const on = entry.feeling === f.id;
                          return (
                            <button
                              key={f.id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => logSession(s.id, today, { feeling: on ? null : f.id })}
                              className={cn("min-h-9 rounded-lg border px-2 text-xs transition-colors", on ? "font-semibold" : "border-white/8 text-muted hover:border-white/20 hover:text-fg")}
                              style={on ? { borderColor: `rgb(${f.color} / 0.5)`, background: `rgb(${f.color} / 0.12)`, color: `rgb(${f.color})` } : undefined}
                            >
                              {f.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {now && doneList.length > 0 && (
        <DoneList
          done={doneList}
          onPick={(x) => {
            setOffset(Math.min(0, daysBetween(dayKey(now, x.session.timezone), x.day)));
            document.getElementById("session-day")?.scrollIntoView({ block: "center", behavior: "smooth" });
          }}
        />
      )}

      <Dialog open={creating || !!editing} onOpenChange={(o) => !o && (setCreating(false), setEditing(null))}>
        {(creating || editing) && (
          <DialogContent title={editing ? "Editar sesión" : "Nueva sesión"} description="Define horario, días y checklist.">
            <SessionForm key={editing?.id ?? "new"} initial={editing ?? emptySession(tz)} submitLabel={editing ? "Guardar cambios" : "Crear sesión"} onSubmit={save} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
