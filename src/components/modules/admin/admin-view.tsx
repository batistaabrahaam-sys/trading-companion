"use client";

import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Dumbbell, LineChart, Lock, MessageSquare, RefreshCw, Search, StickyNote, UserRound, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shell/page-header";
import { RoleBadge } from "@/components/role-badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { EmptyState, ErrorState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { ROLE_LABEL, canAdmin, loadPeople, refreshRoles, setMember, setRole, useMemberOf, useMyRole, type Person, type Role } from "@/lib/roles";
import { Switch } from "@/components/ui/switch";
import { EventsPanel } from "@/components/iglu/events";
import { MedalReviewPanel } from "@/components/iglu/medal-review";
import { useSyncStatus } from "@/lib/sync/status";

const DAY = 86_400_000;
const ACTIVITY = [
  { key: "tasks", icon: CheckCircle2, one: "tarea", many: "tareas" },
  { key: "workouts", icon: Dumbbell, one: "entreno", many: "entrenos" },
  { key: "reading_minutes", icon: BookOpen, one: "min de lectura", many: "min de lectura" },
  { key: "notes", icon: StickyNote, one: "nota", many: "notas" },
  { key: "trading_days", icon: LineChart, one: "día de trading", many: "días de trading" },
  { key: "posts", icon: MessageSquare, one: "publicación", many: "publicaciones" },
] as const;

const date = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" });
function ago(iso: string | null, now: number) {
  if (!iso) return "Todavía no ha entrado";
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  const n = min < 60 ? [min, "minuto"] : min < 1440 ? [Math.floor(min / 60), "hora"] : [Math.floor(min / 1440), "día"];
  if (min < 5) return "Activo ahora";
  if ((n[0] as number) > 30) return `Activo el ${date.format(new Date(iso))}`;
  return `Activo hace ${n[0]} ${n[1]}${n[0] === 1 ? "" : "s"}`;
}
/** People who have not written a name yet get a number: the order in which they joined. */
type Row = Person & { number: number };
const nameOf = (p: Row) => p.name ?? (p.username ? `@${p.username}` : `Penguin ${p.number}`);

type Data = { people: Row[]; at: number } | { error: string };

/** Who uses the app and how much. Never what they write: see app_people() in migration 0022. */
export function AdminView() {
  const role = useMyRole();
  const mode = useSyncStatus((s) => s.mode);
  const allowed = canAdmin(role);
  const [data, setData] = useState<Data | null>(null);
  const [turn, setTurn] = useState(0);
  const [q, setQ] = useState("");
  const [change, setChange] = useState<{ person: Row; role: Role } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let gone = false;
    loadPeople().then(
      (all) => {
        if (gone) return;
        const order = [...all].sort((a, b) => a.joined.localeCompare(b.joined)).map((p) => p.id);
        setData({ people: all.map((p) => ({ ...p, number: order.indexOf(p.id) + 1 })), at: Date.now() });
      },
      (e: Error) => !gone && setData({ error: e.message }),
    );
    return () => {
      gone = true;
    };
  }, [allowed, turn]);

  if (mode === "cloud" && role === null) return <PageSkeleton />;
  if (!allowed)
    return (
      <GlassPanel>
        <EmptyState icon={<Lock />} title="Solo para el equipo fundador" description="Este panel lo ven únicamente el Founder y el Co-Founder de Penguin Companion." />
      </GlassPanel>
    );
  if (!data) return <PageSkeleton />;

  const reload = () => {
    setData(null);
    setTurn((n) => n + 1);
  };
  const people = "people" in data ? data.people : [];
  const now = "at" in data ? data.at : 0;
  const recent = (iso: string | null) => !!iso && now - Date.parse(iso) < 7 * DAY;
  const text = q.trim().toLowerCase();
  const list = people.filter((p) => !text || `${nameOf(p)} ${p.username ?? ""} ${ROLE_LABEL[p.role]}`.toLowerCase().includes(text));

  const confirm = async () => {
    if (!change) return;
    setBusy(true);
    try {
      await setRole(change.person.id, change.role);
      toast.success(`${nameOf(change.person)} ahora es ${ROLE_LABEL[change.role]}`);
      setChange(null);
      setTurn((n) => n + 1);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Equipo"
        title="Panel de administrador"
        description="Las personas de Penguin Companion y cuánto usan la app."
        actions={
          <Button variant="glass" onClick={reload}>
            <RefreshCw /> Actualizar
          </Button>
        }
      />
      {"error" in data ? (
        <ErrorState message={data.error} onRetry={reload} />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-2.5 sm:gap-4">
            {[
              ["Personas", people.length],
              ["Activas esta semana", people.filter((p) => recent(p.last_active)).length],
              ["Nuevas esta semana", people.filter((p) => recent(p.joined)).length],
            ].map(([label, n]) => (
              <GlassPanel key={label} className="p-3.5 sm:p-5">
                <p className="font-display text-2xl font-semibold tabular-nums sm:text-3xl">{n}</p>
                <p className="mt-0.5 text-[11.5px] leading-tight text-muted sm:text-xs">{label}</p>
              </GlassPanel>
            ))}
          </div>
          <MedalReviewPanel
            nameOf={(id) => {
              const p = people.find((x) => x.id === id);
              return p ? nameOf(p) : "Alguien";
            }}
            onChange={() => void refreshRoles()}
          />
          <EventsPanel
            nameOf={(id) => {
              const p = people.find((x) => x.id === id);
              return p ? nameOf(p) : "Alguien";
            }}
            onChange={() => void refreshRoles()}
          />
          <p className="mb-4 flex gap-2.5 rounded-2xl border border-white/8 bg-white/[0.03] p-3.5 text-xs text-muted">
            <Lock className="size-4 shrink-0 text-accent" />
            <span>Aquí solo ves cuánto usan cada sección en los últimos 7 días. Sus notas, mensajes, correos, pesos y ganancias son privados y no aparecen.</span>
          </p>
          <div className="relative mb-4 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar persona…" className="pl-9" aria-label="Buscar persona" />
          </div>
          {!list.length ? (
            <GlassPanel>
              <EmptyState icon={<UsersRound />} title="Nadie con ese nombre" description="Prueba con otra palabra." />
            </GlassPanel>
          ) : (
            <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              {list.map((p) => {
                const done = ACTIVITY.filter((a) => p[a.key] > 0);
                return (
                  <li key={p.id} className="glass menu-solid p-4 sm:p-5" data-testid="person">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.05] font-display text-sm font-semibold">
                        {(p.name ?? p.username)?.trim()[0]?.toUpperCase() ?? <UserRound className="size-4.5 text-muted" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{nameOf(p)}</p>
                        <p className="truncate text-xs text-muted">
                          {p.name && p.username ? `@${p.username}, desde` : "Desde"} el {date.format(new Date(p.joined))}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">{ago(p.last_active, now)}</p>
                        {!p.name && <p className="mt-0.5 text-xs text-orange">Todavía no escribió su nombre</p>}
                      </div>
                      <RoleBadge role={p.role} />
                    </div>
                    <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Actividad de los últimos 7 días">
                      {done.length ? (
                        done.map(({ key, icon: Icon, one, many }) => (
                          <li key={key} className="inline-flex items-center gap-1.5 rounded-lg border border-white/8 bg-white/[0.04] px-2 py-1 text-xs">
                            <Icon className="size-3.5 text-accent" /> {p[key]} {p[key] === 1 ? one : many}
                          </li>
                        ))
                      ) : (
                        <li className="text-xs text-muted">Sin registros esta semana</li>
                      )}
                    </ul>
                    {!canAdmin(p.role) && <MemberSwitch id={p.id} name={nameOf(p)} />}
                    {role === "founder" && p.role !== "founder" && (
                      <label className="mt-3.5 flex items-center justify-between gap-3 border-t border-white/6 pt-3 text-xs text-muted">
                        Tipo de usuario
                        <Select value={p.role} onChange={(e) => setChange({ person: p, role: e.target.value as Role })} className="h-9 w-44" aria-label={`Tipo de ${nameOf(p)}`}>
                          {(["user", "moderator", "cofounder"] as const).map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABEL[r]}
                            </option>
                          ))}
                        </Select>
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      <Dialog open={!!change} onOpenChange={(o) => !o && !busy && setChange(null)}>
        {change && (
          <DialogContent title="Cambiar tipo de usuario">
            <p className="text-sm">
              <strong>{nameOf(change.person)}</strong> pasará de {ROLE_LABEL[change.person.role]} a <strong>{ROLE_LABEL[change.role]}</strong>.{" "}
              {change.role === "cofounder"
                ? "Podrá ver este panel."
                : change.person.role === "cofounder"
                  ? "Dejará de ver este panel."
                  : change.role === "moderator"
                    ? "Es una insignia en su perfil, sin permisos extra."
                    : "Perderá su insignia."}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => setChange(null)}>
                Cancelar
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void confirm()}>
                Cambiar
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

/** Gives Iglu Member by hand while payments are closed. */
function MemberSwitch({ id, name }: { id: string; name: string }) {
  const on = !!useMemberOf(id);
  const [busy, setBusy] = useState(false);
  const change = async (v: boolean) => {
    setBusy(true);
    try {
      await setMember(id, v);
      toast.success(v ? `${name} ya es Iglu Member` : `${name} vuelve a la cuenta gratis`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <label className="mt-3.5 flex h-9 items-center justify-between gap-3 border-t border-white/6 pt-3 text-xs text-muted">
      Iglu Member
      <Switch checked={on} disabled={busy} onCheckedChange={(v) => void change(v)} aria-label={`Iglu Member de ${name}`} />
    </label>
  );
}
