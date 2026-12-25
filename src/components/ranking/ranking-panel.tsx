"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Flame, HeartPulse, Medal, Settings2, Star, Trophy, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useToday } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { addDays } from "@/lib/gym/progress";
import { addMonths, monthLabel, monthOf } from "@/lib/progress/pins";
import { formatDayKey } from "@/lib/time";
import { LIFTS, rankingWeek, type Board } from "@/lib/ranking/compute";
import { loadBoard, loadMember, rankingError, saveMember, useRanking, type RankingMember, type RankingRow } from "@/lib/ranking/api";
import type { ISODate } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { EmptyState, ErrorState, GlassPanel, Skeleton } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type Area = "gym" | "trading";
interface BoardMeta {
  id: Board;
  title: string;
  icon: LucideIcon;
  about: string;
  every: "month" | "week" | null;
  sorts: { id: string | null; label: string }[];
  /** main figure of a row, and the line under the name */
  figure: (r: RankingRow, sort: string | null) => string;
  line: (r: RankingRow) => string;
}

const num = (n: number, d = 1) => n.toLocaleString("es", { maximumFractionDigits: d });
const many = (n: number, one: string, more: string) => `${num(n)} ${n === 1 ? one : more}`;
export const money = (n: number) => `${n < 0 ? "−" : n > 0 ? "+" : ""}$${Math.abs(n).toLocaleString("es", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2, useGrouping: "always" })}`;

const BOARDS: Record<Area, BoardMeta[]> = {
  gym: [
    {
      id: "lifts",
      title: "Penguin Cup",
      icon: Trophy,
      about: "Suma tu mejor peso del mes en los seis ejercicios. Cuenta cualquier serie con técnica correcta o mejor (3 de 5).",
      every: "month",
      sorts: [{ id: null, label: "Total" }, ...LIFTS],
      figure: (r, s) => `${num(s ? r.detail[s] : r.value)} kg`,
      line: (r) => LIFTS.filter((l) => r.detail[l.id] > 0).map((l) => `${l.label} ${num(r.detail[l.id])}`).join(", "),
    },
    {
      id: "cardio",
      title: "Penguin Athlete",
      icon: HeartPulse,
      about: "El mejor cardio de la semana. Cada minuto suave da 1 punto, moderado 1,5 e intenso 2.",
      every: "week",
      sorts: [{ id: null, label: "Puntos" }, { id: "minutes", label: "Minutos" }, { id: "km", label: "Distancia" }],
      figure: (r, s) => (s === "km" ? `${num(r.detail.km)} km` : s === "minutes" ? `${num(r.detail.minutes, 0)} min` : `${num(r.value, 0)} pts`),
      line: (r) => [many(r.detail.sessions, "sesión", "sesiones"), `${num(r.detail.minutes, 0)} min`, r.detail.km ? `${num(r.detail.km)} km` : ""].filter(Boolean).join(", "),
    },
    {
      id: "consistency",
      title: "Consistencia",
      icon: Flame,
      about: "De 0 a 100. La mitad son tus días seguidos entrenando, con el máximo en 6 para que descanses. La otra mitad es la intensidad: carga, cantidad de ejercicios y técnica.",
      every: "month",
      sorts: [{ id: null, label: "Puntaje" }, { id: "streak", label: "Días seguidos" }, { id: "load", label: "Carga" }],
      figure: (r, s) => (s === "streak" ? many(r.detail.streak, "día", "días") : s === "load" ? `${num(r.detail.load, 0)} kg` : num(r.value)),
      line: (r) => `${many(r.detail.streak, "día seguido", "días seguidos")}, ${many(r.detail.workouts, "entreno", "entrenos")}, ${num(r.detail.exercises)} ejercicios por entreno, técnica ${num(r.detail.technique)}`,
    },
    {
      id: "level",
      title: "Nivel",
      icon: Star,
      about: "Tu nivel de Gym Zone, desde tu primer entrenamiento.",
      every: null,
      sorts: [],
      figure: (r) => `Nivel ${r.detail.level}`,
      line: (r) => `${num(r.detail.xp, 0)} XP`,
    },
  ],
  trading: [
    {
      id: "trading",
      title: "Ranking del mes",
      icon: Trophy,
      about: "De 0 a 100. Lo que más vale es la consistencia: tus días tradeados seguidos, de lunes a viernes, con el máximo en 10. Después las victorias, y por último el profit, que suma hasta 20.",
      every: "month",
      sorts: [{ id: null, label: "Puntaje" }, { id: "winStreak", label: "Racha de victorias" }, { id: "profit", label: "Profit" }, { id: "streak", label: "Días seguidos" }],
      figure: (r, s) => (s === "profit" ? money(r.detail.profit) : s === "winStreak" ? `${num(r.detail.winStreak)} TP` : s === "streak" ? many(r.detail.streak, "día", "días") : num(r.value)),
      line: (r) => `${many(r.detail.streak, "día seguido", "días seguidos")}, ${r.detail.wins} TP y ${r.detail.losses} SL, ${money(r.detail.profit)}`,
    },
  ],
};

const MEDAL = ["text-[#f5c542]", "text-[#c9d1dc]", "text-[#d08a4e]"];

export function RankingPanel({ area }: { area: Area }) {
  const today = useToday();
  const mode = useSyncStatus((s) => s.mode);
  const member = useRanking((s) => s.member);
  const [id, setId] = useState<Board>(BOARDS[area][0].id);
  const [editing, setEditing] = useState(false);
  const board = BOARDS[area].find((b) => b.id === id)!;

  useEffect(() => {
    if (mode === "cloud" && member === undefined) loadMember().catch(() => {});
  }, [mode, member]);

  if (!today) return null;
  if (mode !== "cloud")
    return (
      <GlassPanel>
        <EmptyState icon={<Trophy />} title="Inicia sesión para competir" description="El ranking compara cuentas de Penguin Companion. En este dispositivo estás en modo local." />
      </GlassPanel>
    );
  const joined = !!member?.[area];

  return (
    <div className="space-y-4">
      {member !== undefined && !joined && (
        <GlassPanel className="flex flex-wrap items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/8 bg-white/[0.04] text-accent">
            <Medal className="size-6" />
          </span>
          <div className="min-w-0 flex-1 basis-60">
            <p className="font-display font-semibold">Entra al ranking {area === "gym" ? "del gym" : "de trading"}</p>
            <p className="text-sm text-muted">Eliges un apodo y decides qué compartir. Hasta entonces nadie ve tus datos.</p>
          </div>
          <Button variant="primary" onClick={() => setEditing(true)}>
            Participar
          </Button>
        </GlassPanel>
      )}

      {BOARDS[area].length > 1 && (
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4" role="tablist" aria-label="Rankings">
          {BOARDS[area].map((b) => (
            <button
              key={b.id}
              type="button"
              role="tab"
              aria-selected={b.id === id}
              onClick={() => setId(b.id)}
              className={cn("flex items-center gap-2.5 rounded-2xl border px-3 py-3 text-left text-sm font-medium transition-colors", b.id === id ? "border-accent/40 bg-accent/12 text-fg" : "border-white/8 bg-white/[0.03] text-muted hover:text-fg")}
            >
              <b.icon className={cn("size-4.5 shrink-0", b.id === id && "text-accent")} />
              <span className="min-w-0 truncate">{b.title}</span>
            </button>
          ))}
        </div>
      )}
      <BoardView key={board.id} board={board} today={today} joined={joined} onEdit={() => setEditing(true)} />

      <Dialog open={editing} onOpenChange={setEditing}>
        {editing && (
          <DialogContent title={member ? "Mi participación" : "Entrar al ranking"} description="Los demás usuarios verán tu apodo y las cifras de lo que actives.">
            <JoinForm member={member ?? null} area={area} onDone={() => setEditing(false)} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function BoardView({ board, today, joined, onEdit }: { board: BoardMeta; today: ISODate; joined: boolean; onEdit: () => void }) {
  const version = useRanking((s) => s.version);
  const [back, setBack] = useState(0);
  const [sort, setSort] = useState<string | null>(null);
  const [result, setResult] = useState<{ key: string; rows?: RankingRow[]; error?: string } | null>(null);
  const [retry, setRetry] = useState(0);

  const week = addDays(rankingWeek(today), -7 * back);
  const month = addMonths(monthOf(today), -back);
  const period = board.every === "week" ? week : board.every === "month" ? month : "all";
  const label =
    board.every === "week" ? `${formatDayKey(week, { day: "numeric", month: "short" })} a ${formatDayKey(addDays(week, 6), { day: "numeric", month: "short" })}` : board.every === "month" ? monthLabel(month, { year: true }) : "";
  const key = `${period}|${sort}`;

  useEffect(() => {
    let gone = false;
    loadBoard(board.id, period, sort)
      .then((rows) => !gone && setResult({ key, rows }))
      .catch((e) => !gone && setResult({ key, error: rankingError(e) }));
    return () => {
      gone = true;
    };
  }, [board.id, period, sort, key, version, retry]);

  const current = result?.key === key ? result : null;
  const rows = current?.rows;
  const winner = back > 0 && !sort && rows?.length ? rows.filter((r) => r.pos === 1).map((r) => r.name) : [];
  return (
    <GlassPanel>
      <div className="flex flex-wrap items-center gap-3">
        <board.icon className="size-5 text-accent" />
        <h2 className="min-w-0 flex-1 basis-44 font-display text-lg font-semibold">{board.title}</h2>
        {joined && (
          <Button size="icon-sm" variant="ghost" aria-label="Mi participación" onClick={onEdit}>
            <Settings2 />
          </Button>
        )}
        {board.every && (
          <div className="flex items-center gap-1">
            <Button size="icon-sm" variant="ghost" aria-label={board.every === "week" ? "Semana anterior" : "Mes anterior"} disabled={back >= 12} onClick={() => setBack(back + 1)}>
              <ChevronLeft />
            </Button>
            <span className="min-w-28 text-center text-xs font-medium first-letter:uppercase">{label}</span>
            <Button size="icon-sm" variant="ghost" aria-label={board.every === "week" ? "Semana siguiente" : "Mes siguiente"} disabled={!back} onClick={() => setBack(back - 1)}>
              <ChevronRight />
            </Button>
          </div>
        )}
      </div>
      <p className="mt-2 max-w-3xl text-sm text-muted">{board.about}</p>

      {board.sorts.length > 0 && (
        <div className="scrollbar-none -mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1" role="group" aria-label="Ordenar por">
          {board.sorts.map((s) => (
            <button
              key={s.label}
              type="button"
              aria-pressed={sort === s.id}
              onClick={() => setSort(s.id)}
              className={cn("h-8 shrink-0 rounded-full border px-3 text-xs font-medium", sort === s.id ? "border-accent/40 bg-accent/12 text-accent" : "border-white/8 text-muted hover:text-fg")}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}

      {winner.length > 0 && (
        <p className="mt-4 flex items-center gap-2 rounded-xl border border-[#f5c542]/30 bg-[#f5c542]/10 px-3 py-2.5 text-sm">
          <Trophy className="size-4 shrink-0 text-[#f5c542]" />
          <span>
            {winner.length > 1 ? "Ganaron" : "Ganó"} <b className="font-semibold">{winner.join(" y ")}</b>
          </span>
        </p>
      )}

      <div className="mt-4" aria-live="polite">
        {!current ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : current.error ? (
          <ErrorState message={current.error} onRetry={() => setRetry((n) => n + 1)} />
        ) : !rows?.length ? (
          <EmptyState compact icon={<board.icon />} title={back ? "Nadie participó en esas fechas" : "Todavía no hay nadie aquí"} description={back ? undefined : "Registra lo tuyo y toma el primer puesto."} />
        ) : (
          <ol className="space-y-1.5">
            {rows.map((r) => (
              <li key={r.name} className={cn("flex items-center gap-3 rounded-2xl border px-3 py-2.5", r.me ? "border-accent/40 bg-accent/10" : "border-white/6 bg-white/[0.02]")}>
                <span className="grid w-8 shrink-0 place-items-center text-sm font-semibold text-muted tabular-nums">
                  {r.pos <= 3 ? <Medal className={cn("size-6", MEDAL[r.pos - 1])} aria-hidden /> : r.pos}
                  {r.pos <= 3 && <span className="sr-only">Puesto {r.pos}</span>}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {r.name}
                    {r.me && <span className="ml-1.5 text-xs font-medium text-accent">Tú</span>}
                  </p>
                  <p className="text-xs text-pretty text-muted">{board.line(r)}</p>
                </div>
                <span className="shrink-0 font-display text-base font-semibold tabular-nums">{board.figure(r, sort)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
      <p className="mt-4 text-xs text-muted">Las cifras son las que anota cada persona. No están verificadas.</p>
    </GlassPanel>
  );
}

function JoinForm({ member, area, onDone }: { member: RankingMember | null; area: Area; onDone: () => void }) {
  const displayName = useAppStore((s) => s.settings.displayName);
  const showTrading = useAppStore((s) => s.settings.showTrading);
  const [name, setName] = useState(member?.name ?? displayName.slice(0, 20));
  const [gym, setGym] = useState(member?.gym || area === "gym");
  const [trading, setTrading] = useState(member?.trading || area === "trading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const none = !gym && !trading;

  const save = async (m: RankingMember) => {
    setBusy(true);
    setError(null);
    try {
      await saveMember(m);
      toast.success(m.gym || m.trading ? "Listo, ya participas" : "Saliste del ranking");
      onDone();
    } catch (e) {
      setError(rankingError(e));
      setBusy(false);
    }
  };
  const option = (label: string, text: string, on: boolean, set: (v: boolean) => void) => (
    <label className="flex items-center gap-4 rounded-2xl border border-white/8 bg-white/[0.03] p-3.5">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{text}</span>
      </span>
      <Switch checked={on} onCheckedChange={set} aria-label={label} />
    </label>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void save({ name, gym, trading });
      }}
    >
      <Field label="Apodo" hint="Puede ser distinto de tu nombre real.">
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} required minLength={3} placeholder="Tu apodo" />
      </Field>
      {option("Gym", "Tus mejores pesos, tu cardio, tu constancia y tu nivel.", gym, setGym)}
      {(showTrading || member?.trading) && option("Trading", "Tus días tradeados, victorias, derrotas y el profit del mes.", trading, setTrading)}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {member && (
          <Button type="button" variant="ghost" disabled={busy} onClick={() => save({ name: member.name, gym: false, trading: false })}>
            Salir y borrar mis datos
          </Button>
        )}
        <Button type="submit" variant="primary" disabled={busy || none}>
          {member ? "Guardar" : "Participar"}
        </Button>
      </div>
    </form>
  );
}
