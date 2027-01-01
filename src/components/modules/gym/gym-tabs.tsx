"use client";

import { useMemo, useState } from "react";
import { Award, BarChart3, CheckCircle2, Circle, Dumbbell, Eye, EyeOff, Lock, Pencil, Repeat2, Save, Sparkles, Trash2, TrendingUp, Trophy, UserRound, Medal } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { GlassPanel, PanelHeader, EmptyState } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea, Field } from "@/components/ui/input";
import { deleteWorkout, restoreWorkout, updateProfile, useGymPrivate } from "@/lib/gym/actions";
import { MUSCLES, MUSCLE_LABEL, TECHNIQUE_LABEL, cardioSummary, entryName } from "@/lib/gym/catalog";
import { GYM_PINS, XP, type GymMonth, type GymStats } from "@/lib/gym/progress";
import { PIN_META, monthLabel, pinIndex } from "@/lib/progress/pins";
import { GYM_RANKS, rankInfo, rankInk } from "@/lib/gym/ranks";
import { RankFrame } from "./rank-frame";
import { PinBadge } from "@/components/ui/pin-badge";
import type { GymProfile, GymWorkout, MuscleGroup } from "@/types/domain";
import { ShareWorkoutButton } from "@/components/modules/progress/share-dialog";
import { MuscleMap } from "./muscle-map";
import { MetricLine, MuscleFrequencyChart, Sparkbars, WeeklyActivityChart } from "./gym-charts";

export const EXPERIENCE_LABEL: Record<GymProfile["experience"], string> = { new: "Principiante", intermediate: "Intermedio", advanced: "Avanzado" };
export const TRAINING_LABEL: Record<GymProfile["trainingType"], string> = { gym: "Gimnasio", calisthenics: "Calistenia", mixed: "Mixto" };

const th = "px-2 py-1.5 text-left font-medium text-muted";
const td = "px-2 py-1.5 tabular-nums";

/* -------------------------------- workouts -------------------------------- */
export function WorkoutsTab({ workouts, onLog }: { workouts: GymWorkout[]; onLog: (s: { workout?: GymWorkout; template?: GymWorkout }) => void }) {
  const list = [...workouts].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  if (!list.length)
    return (
      <GlassPanel>
        <EmptyState icon={<Dumbbell />} title="Tu historial está vacío" description="Cada entrenamiento que registres aparecerá aquí, con sus ejercicios y series." action={<Button variant="primary" onClick={() => onLog({})}>Registrar entrenamiento</Button>} />
      </GlassPanel>
    );
  return (
    <ul className="space-y-3" aria-label="Historial de entrenamientos">
      {list.map((w) => (
        <li key={w.id}>
          <GlassPanel>
            <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-display text-[15px] font-semibold">{w.title}</p>
                <p className="text-xs text-muted">
                  {w.date}
                  {w.durationMin ? ` · ${w.durationMin} min` : ""} · {[...new Set(w.exercises.map((e) => MUSCLE_LABEL[e.muscle]))].join(", ")}
                </p>
              </div>
              <div className="-ml-2.5 flex flex-wrap gap-1 sm:ml-0">
                <ShareWorkoutButton workout={w} />
                <Button size="sm" variant="ghost" onClick={() => onLog({ template: w })} aria-label={`Repetir ${w.title}`}>
                  <Repeat2 /> Repetir
                </Button>
                <Button size="sm" variant="ghost" onClick={() => onLog({ workout: w })} aria-label={`Editar ${w.title}`}>
                  <Pencil /> Editar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Eliminar ${w.title}`}
                  onClick={() => {
                    deleteWorkout(w.id);
                    toast.success("Entrenamiento eliminado", { action: { label: "Deshacer", onClick: () => restoreWorkout(w.id) } });
                  }}
                >
                  <Trash2 />
                </Button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[460px] text-xs">
                <thead>
                  <tr className="border-b border-white/6">
                    <th className={th}>Ejercicio</th>
                    <th className={th}>Series</th>
                    <th className={th}>Reps por serie</th>
                    <th className={th}>Peso</th>
                    <th className={th}>Técnica</th>
                  </tr>
                </thead>
                <tbody>
                  {w.exercises.map((e) => (
                    <tr key={e.id} className="border-b border-white/[0.03] last:border-0">
                      <td className="px-2 py-1.5">
                        <span className="font-medium text-fg">{entryName(e)}</span>
                        {e.calisthenics && <span className="ml-1.5 text-[10px] text-[rgb(var(--cyan))]">calistenia</span>}
                        {e.notes && <span className="block text-[11px] text-muted">{e.notes}</span>}
                      </td>
                      {e.muscle === "cardio" ? (
                        <td className={td} colSpan={4}>
                          {cardioSummary(e)}
                        </td>
                      ) : (
                        <>
                          <td className={td}>{e.sets.length || "—"}</td>
                          <td className={td}>{e.sets.length ? e.sets.map((s) => s.reps || "—").join(" · ") : "—"}</td>
                          <td className={td}>
                            {!e.sets.length ? "—" : e.sets.some((s) => s.weightKg) ? e.sets.map((s) => (s.weightKg ? `${s.weightKg}` : "—")).join(" · ") + " kg" : "Peso corporal"}
                          </td>
                          <td className={td}>
                            {e.technique}/5 <span className="text-muted">{TECHNIQUE_LABEL[e.technique]}</span>
                          </td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {w.notes && <p className="mt-2 border-t border-white/6 pt-2 text-xs text-muted">{w.notes}</p>}
          </GlassPanel>
        </li>
      ))}
    </ul>
  );
}

/* --------------------------------- muscles --------------------------------- */
export function MusclesTab({ stats, workouts }: { stats: GymStats; workouts: GymWorkout[] }) {
  const [sel, setSel] = useState<MuscleGroup>(() => [...stats.muscles].sort((a, b) => b.setsRecent - a.setsRecent)[0]?.id ?? "chest");
  const m = stats.muscles.find((x) => x.id === sel)!;
  const recent = useMemo(
    () =>
      [...workouts]
        .sort((a, b) => b.date.localeCompare(a.date))
        .flatMap((w) => w.exercises.filter((e) => e.muscle === sel).map((e) => ({ w, e })))
        .slice(0, 8),
    [workouts, sel],
  );
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <GlassPanel>
        <PanelHeader title="Mapa muscular" subtitle="Toca un grupo para ver su detalle" icon={<Dumbbell />} />
        <MuscleMap muscles={stats.muscles} selected={sel} onSelect={setSel} />
        <div className="mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Grupos musculares">
          {MUSCLES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => setSel(g.id)}
              aria-pressed={sel === g.id}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                sel === g.id ? "border-[rgb(var(--emerald)/0.6)] bg-[rgb(var(--emerald)/0.14)] text-[rgb(var(--emerald))]" : "border-white/10 text-muted hover:text-fg",
              )}
            >
              {g.label}
            </button>
          ))}
        </div>
      </GlassPanel>
      <GlassPanel>
        <PanelHeader title={m.label} subtitle={m.lastDate ? `Último entreno: ${m.lastDate}` : "Aún sin entrenar"} icon={<TrendingUp />} />
        <div className="mb-4">
          <div className="mb-1 flex justify-between text-xs">
            <span className="font-semibold">Nivel de progresión {m.level}/10</span>
            <span className="text-muted">{m.sets} series en total</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-label={`Progreso de ${m.label} al siguiente nivel`} aria-valuenow={Math.round(m.levelPct * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-[rgb(var(--emerald))] transition-[width]" style={{ width: `${(m.level >= 10 ? 1 : m.levelPct) * 100}%` }} />
          </div>
          <p className="mt-1 text-[11px] text-muted">El nivel sube con las series acumuladas de forma constante, no con el peso.</p>
        </div>
        <div className="mb-4 grid grid-cols-3 gap-2 text-center">
          <Mini label="Entrenamientos" value={m.workouts} />
          <Mini label="Series (14 días)" value={m.setsRecent} />
          <Mini label="Ejercicios" value={m.exercises.length} />
        </div>
        <p className="mb-1.5 text-xs text-muted">Evolución: series por semana (8 semanas)</p>
        <Sparkbars values={m.weekly.map((w) => w.sets)} label={`Series semanales de ${m.label}: ${m.weekly.map((w) => w.sets).join(", ")}`} />
        <p className="mt-4 mb-1.5 text-xs font-semibold text-muted">Ejercicios asociados</p>
        {m.exercises.length ? (
          <div className="flex flex-wrap gap-1.5">
            {m.exercises.map((e) => (
              <span key={e.name} className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px]">
                {e.name} · {e.count}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">Registra un ejercicio de {m.label.toLowerCase()} para verlo aquí.</p>
        )}
        <p className="mt-4 mb-1.5 text-xs font-semibold text-muted">Historial reciente</p>
        {recent.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[380px] text-xs">
              <thead>
                <tr className="border-b border-white/6">
                  <th className={th}>Fecha</th>
                  <th className={th}>Ejercicio</th>
                  <th className={th}>Series × reps</th>
                  <th className={th}>Técnica</th>
                </tr>
              </thead>
              <tbody>
                {recent.map(({ w, e }) => (
                  <tr key={`${w.id}-${e.id}`} className="border-b border-white/[0.03] last:border-0">
                    <td className={td}>{w.date}</td>
                    <td className="px-2 py-1.5">{entryName(e)}</td>
                    <td className={td}>
                      {e.sets.length} × {e.sets.map((s) => s.reps).join("/")}
                      {e.sets.some((s) => s.weightKg) && ` · ${Math.max(...e.sets.map((s) => s.weightKg ?? 0))} kg`}
                    </td>
                    <td className={td}>{e.technique}/5</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-muted">Sin registros todavía.</p>
        )}
      </GlassPanel>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="glass-inset rounded-xl px-2 py-2.5">
      <p className="font-display text-lg font-semibold tabular-nums">{value}</p>
      <p className="text-[10px] text-muted">{label}</p>
    </div>
  );
}

/* ---------------------------------- stats ---------------------------------- */
export function StatsTab({ stats }: { stats: GymStats }) {
  const exercises = useMemo(() => [...stats.exerciseHistory.entries()].sort((a, b) => b[1].sessions.length - a[1].sessions.length), [stats]);
  const [exKey, setExKey] = useState(exercises[0]?.[0] ?? "");
  const ex = stats.exerciseHistory.get(exKey) ?? exercises[0]?.[1];
  const [showTable, setShowTable] = useState(false);
  if (!stats.workouts)
    return (
      <GlassPanel>
        <EmptyState icon={<BarChart3 />} title="Sin datos todavía" description="Las estadísticas se calculan con tus entrenamientos registrados." />
      </GlassPanel>
    );
  const weighted = ex?.sessions.some((s) => s.bestWeight > 0);
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <GlassPanel>
          <PanelHeader
            title="Frecuencia de entrenamiento"
            subtitle="Entrenamientos por semana"
            icon={<BarChart3 />}
            action={
              <Button size="sm" variant="ghost" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}>
                {showTable ? "Ver gráfico" : "Ver tabla"}
              </Button>
            }
          />
          {showTable ? (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-white/6">
                  <th className={th}>Semana del</th>
                  <th className={th}>Entrenamientos</th>
                </tr>
              </thead>
              <tbody>
                {stats.weekly.map((w) => (
                  <tr key={w.week} className="border-b border-white/[0.03] last:border-0">
                    <td className={td}>{w.week}</td>
                    <td className={td}>{w.workouts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <WeeklyActivityChart weekly={stats.weekly} height={240} />
          )}
        </GlassPanel>
        <GlassPanel>
          <PanelHeader title="Volumen por grupo muscular" subtitle="Series en los últimos 14 días" icon={<Dumbbell />} />
          <MuscleFrequencyChart muscles={stats.muscles} />
        </GlassPanel>
      </div>

      <GlassPanel>
        <PanelHeader
          title="Progresión por ejercicio"
          subtitle="Cada punto es una sesión"
          icon={<TrendingUp />}
          action={
            <Select value={exKey || exercises[0]?.[0]} onChange={(e) => setExKey(e.target.value)} aria-label="Ejercicio" className="h-8 w-52 text-xs">
              {exercises.map(([k, h]) => (
                <option key={k} value={k}>
                  {h.name} ({h.sessions.length})
                </option>
              ))}
            </Select>
          }
        />
        {ex && (
          <>
            <div className={cn("grid gap-5", weighted && "lg:grid-cols-2")}>
              <div>
                <p className="mb-1 text-xs text-muted">Repeticiones totales por sesión</p>
                <MetricLine data={ex.sessions.map((s) => ({ date: s.date, reps: s.reps }))} dataKey="reps" name="Repeticiones" unit="reps" />
              </div>
              {weighted && (
                <div>
                  <p className="mb-1 text-xs text-muted">Peso de trabajo más alto por sesión</p>
                  <MetricLine data={ex.sessions.map((s) => ({ date: s.date, kg: s.bestWeight }))} dataKey="kg" name="Peso" unit="kg" />
                </div>
              )}
            </div>
            <p className="mt-4 mb-1.5 text-xs font-semibold text-muted">Historial de {ex.name}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-xs">
                <thead>
                  <tr className="border-b border-white/6">
                    <th className={th}>Fecha</th>
                    <th className={th}>Series</th>
                    <th className={th}>Reps totales</th>
                    <th className={th}>Peso máx.</th>
                    <th className={th}>Técnica</th>
                  </tr>
                </thead>
                <tbody>
                  {[...ex.sessions].reverse().map((s, i) => (
                    <tr key={`${s.workoutId}-${i}`} className="border-b border-white/[0.03] last:border-0">
                      <td className={td}>{s.date}</td>
                      <td className={td}>{s.sets}</td>
                      <td className={td}>{s.reps}</td>
                      <td className={td}>{s.bestWeight ? `${s.bestWeight} kg` : "—"}</td>
                      <td className={td}>{s.technique}/5</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </GlassPanel>
    </div>
  );
}

/* ------------------------------- ranks & badges ------------------------------- */
export function RanksTab({ stats }: { stats: GymStats }) {
  const mp = stats.monthPin;
  const curIdx = pinIndex(mp.pin);
  const past = stats.pinHistory.filter((h) => !h.current);
  const rank = rankInfo(stats.xp);
  return (
    <div className="space-y-5">
      <GlassPanel data-testid="gym-ranks">
        <PanelHeader title="Tu rango" subtitle="Con toda tu XP de Gym Zone. No se reinicia. Cuanto más alto, más luz tiene el marco de tu pin." icon={<Medal />} />
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {GYM_RANKS.map((r, i) => {
            const reached = i <= rank.index;
            return (
              <li key={r.id} aria-current={i === rank.index ? "step" : undefined} className="glass-inset flex flex-col items-center rounded-2xl px-3 pt-7 pb-4 text-center" style={i === rank.index ? { boxShadow: `inset 0 0 0 1px rgb(${r.color} / 0.65)` } : undefined}>
                <RankFrame rank={i} size={96} still={!reached} className={reached ? undefined : "opacity-60"}>
                  <PinBadge tier={mp.pin ?? "bronze"} locked={!mp.pin} icon={Dumbbell} size={58} />
                </RankFrame>
                <p className="mt-5 font-display font-semibold" style={{ color: reached ? rankInk(r) : undefined }}>
                  {r.name}
                </p>
                <p className="text-[11px] text-muted tabular-nums">{r.xp ? `${r.xp.toLocaleString("es")} XP en total` : "Desde el inicio"}</p>
                {i === rank.index && <p className="mt-1 text-[11px] font-semibold text-[rgb(var(--emerald))]">Tu rango</p>}
                {i === rank.index + 1 && <p className="mt-1 text-[11px] font-semibold tabular-nums">Te faltan {rank.left.toLocaleString("es")} XP</p>}
              </li>
            );
          })}
        </ol>
      </GlassPanel>

      <GlassPanel>
        <PanelHeader
          title={`Pin de ${monthLabel(mp.month, { year: false })}`}
          subtitle="Cada mes empieza de cero: XP del mes + retos de constancia, técnica y progreso"
          icon={<Trophy />}
        />
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {GYM_PINS.map((rule, i) => {
            const meta = PIN_META[rule.id];
            const reached = i <= curIdx;
            const isNext = i === curIdx + 1;
            return (
              <li
                key={rule.id}
                className={cn("glass-inset flex flex-col items-center rounded-2xl p-4 text-center", isNext && "col-span-2 sm:col-span-3 xl:col-span-2")}
                style={i === curIdx ? { boxShadow: `inset 0 0 0 1px rgb(${meta.color} / 0.6), 0 0 40px -12px rgb(${meta.color} / 0.6)` } : undefined}
                aria-current={i === curIdx ? "step" : undefined}
              >
                <PinBadge tier={rule.id} icon={Dumbbell} size={64} locked={!reached} />
                <p className="mt-2 font-display font-semibold" style={{ color: reached ? `rgb(${meta.color})` : undefined }}>
                  {meta.name}
                </p>
                <p className="text-[11px] text-muted">{rule.xp.toLocaleString("es")} XP en el mes</p>
                {i === curIdx && <p className="mt-1 text-[11px] font-semibold text-[rgb(var(--emerald))]">Tu pin de este mes</p>}
                {isNext && <NextPin month={mp} />}
                {!reached && !isNext && <p className="mt-2 text-[11px] text-muted">{rule.challenges(mp).length} retos</p>}
              </li>
            );
          })}
        </ol>
      </GlassPanel>

      <GlassPanel>
        <PanelHeader title="Tu colección de pines" subtitle="Un pin por mes entrenado. Se guardan para siempre." icon={<Award />} />
        {past.length ? (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {past.map((h) => (
              <li key={h.month} className="glass-inset flex flex-col items-center gap-1.5 rounded-2xl p-3 text-center">
                {h.pin ? <PinBadge tier={h.pin} icon={Dumbbell} size={56} /> : <PinBadge tier="bronze" icon={Dumbbell} size={56} locked label="Sin pin" />}
                <p className="text-xs font-medium first-letter:uppercase">{monthLabel(h.month)}</p>
                <p className="text-[11px] text-muted">
                  {h.pin ? PIN_META[h.pin].name : "Sin pin"} · {h.workouts} entrenos
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">Al terminar este mes, su pin aparecerá aquí. Cada mes que entrenes suma uno a tu colección.</p>
        )}
      </GlassPanel>

      <GlassPanel>
        <PanelHeader title="Logros" subtitle={`${stats.achievements.filter((a) => a.unlocked).length} de ${stats.achievements.length} desbloqueados`} icon={<Sparkles />} />
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {stats.achievements.map((a) => (
            <li key={a.id} className={cn("flex items-center gap-3 rounded-xl border px-3 py-2.5", a.unlocked ? "border-[rgb(246_196_70/0.35)] bg-[rgb(246_196_70/0.06)]" : "border-white/6 opacity-60")}>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-full", a.unlocked ? "bg-[rgb(246_196_70/0.15)] text-[rgb(246,196,70)]" : "bg-white/5 text-muted")}>
                {a.unlocked ? <Trophy className="size-4" /> : <Lock className="size-4" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium">{a.title}</p>
                <p className="text-[11px] text-muted">{a.description}</p>
              </div>
              <span className="shrink-0 text-[11px] font-semibold text-muted">
                {a.unlocked ? "Desbloqueado" : "Bloqueado"} · +{a.xp}
              </span>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <div className="grid gap-5 lg:grid-cols-2">
        <GlassPanel>
          <PanelHeader title="Cómo se gana XP" icon={<Sparkles />} />
          <table className="w-full text-xs">
            <tbody>
              {[
                ["Completar un entrenamiento (hasta 2 por día)", XP.workout],
                ["Registrar un ejercicio", XP.exercise],
                ["Técnica 4/5 o 5/5 en un ejercicio", XP.technique],
                ["Mejora personal con técnica 3/5 o más", XP.progress],
                ["Semana constante (2+ entrenamientos)", XP.consistentWeek],
                ["Semana sólida (3+ entrenamientos)", `+${XP.strongWeek}`],
                ["Cardio registrado (+10 si dura 20 min o más)", XP.exercise],
                ["Cumplir un objetivo", XP.goal],
                ["Desbloquear un logro", "25–250"],
              ].map(([l, v]) => (
                <tr key={String(l)} className="border-b border-white/[0.04] last:border-0">
                  <td className="py-1.5 pr-2">{l}</td>
                  <td className="py-1.5 text-right font-semibold text-[rgb(var(--emerald))] tabular-nums">{typeof v === "number" ? `+${v}` : v} XP</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-[11px] text-muted">Nunca se usa tu peso corporal, altura o apariencia. Los descansos forman parte del entrenamiento: la constancia se mide por semanas, no por días seguidos.</p>
        </GlassPanel>
        <GlassPanel>
          <PanelHeader title="XP reciente" subtitle={`${stats.xp} XP en total`} icon={<TrendingUp />} />
          {stats.xpEvents.length ? (
            <ul className="scrollbar-thin max-h-72 space-y-1 overflow-y-auto pr-1">
              {stats.xpEvents.slice(0, 40).map((e, i) => (
                <li key={i} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate">
                    <span className="text-muted tabular-nums">{e.date}</span> · {e.label}
                  </span>
                  <span className="shrink-0 font-semibold text-[rgb(var(--emerald))] tabular-nums">+{e.xp}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted">Aún no has ganado XP.</p>
          )}
        </GlassPanel>
      </div>
    </div>
  );
}

/* --------------------------------- profile --------------------------------- */
export function ProfileTab({ profile }: { profile: GymProfile }) {
  const [form, setForm] = useState({ username: profile.username, goals: profile.goals, experience: profile.experience, trainingType: profile.trainingType, preferences: profile.preferences });
  const priv = useGymPrivate();
  const [h, setH] = useState(priv.heightCm != null ? String(priv.heightCm) : "");
  const [wt, setWt] = useState(priv.weightKg != null ? String(priv.weightKg) : "");
  const [showPriv, setShowPriv] = useState(false);
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <GlassPanel>
        <PanelHeader title="Perfil deportivo" icon={<UserRound />} />
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            updateProfile({ ...form, username: form.username.trim().slice(0, 40), goals: form.goals.trim().slice(0, 500), preferences: form.preferences.trim().slice(0, 500) });
            toast.success("Perfil guardado");
          }}
        >
          <Field label="Nombre de usuario">
            <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} maxLength={40} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Experiencia">
              <Select value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value as GymProfile["experience"] })}>
                {Object.entries(EXPERIENCE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tipo de entrenamiento">
              <Select value={form.trainingType} onChange={(e) => setForm({ ...form, trainingType: e.target.value as GymProfile["trainingType"] })}>
                {Object.entries(TRAINING_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Objetivos">
            <Textarea value={form.goals} onChange={(e) => setForm({ ...form, goals: e.target.value })} rows={3} maxLength={500} placeholder="Ej. Ganar constancia, hacer 10 dominadas seguidas, mejorar postura…" />
          </Field>
          <Field label="Preferencias">
            <Textarea value={form.preferences} onChange={(e) => setForm({ ...form, preferences: e.target.value })} rows={2} maxLength={500} placeholder="Ej. Entreno por la tarde, 3 días por semana, en casa…" />
          </Field>
          <Button type="submit" variant="primary">
            <Save /> Guardar perfil
          </Button>
        </form>
      </GlassPanel>
      <GlassPanel>
        <PanelHeader
          title="Datos corporales (opcional)"
          subtitle="Privados · solo en este dispositivo"
          icon={<Lock />}
          action={
            <Button size="icon-sm" variant="ghost" onClick={() => setShowPriv((v) => !v)} aria-label={showPriv ? "Ocultar datos" : "Mostrar datos"} aria-pressed={showPriv}>
              {showPriv ? <EyeOff /> : <Eye />}
            </Button>
          }
        />
        <p className="mb-3 text-xs text-muted">
          No son obligatorios, no se sincronizan con la nube y no se usan nunca para calcular XP, niveles ni pines. Solo están aquí por si quieres tenerlos a mano.
        </p>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const hn = Number(h.replace(",", "."));
            const wn = Number(wt.replace(",", "."));
            priv.set({ heightCm: h.trim() && hn > 0 && hn < 300 ? hn : null, weightKg: wt.trim() && wn > 0 && wn < 500 ? wn : null });
            toast.success("Guardado solo en este dispositivo");
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Altura (cm)">
              <Input type={showPriv ? "text" : "password"} inputMode="decimal" value={h} onChange={(e) => setH(e.target.value)} autoComplete="off" />
            </Field>
            <Field label="Peso corporal (kg)">
              <Input type={showPriv ? "text" : "password"} inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} autoComplete="off" />
            </Field>
          </div>
          <div className="flex gap-2">
            <Button type="submit" variant="glass">
              Guardar
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                priv.clear();
                setH("");
                setWt("");
                toast.success("Datos corporales borrados");
              }}
            >
              Borrar
            </Button>
          </div>
        </form>
      </GlassPanel>
    </div>
  );
}

function NextPin({ month }: { month: GymMonth }) {
  if (!month.next) return null;
  const meta = PIN_META[month.next.id];
  return (
    <div className="mt-3 w-full space-y-2 text-left">
      <div>
        <div className="mb-0.5 flex justify-between text-[11px]">
          <span>XP del mes</span>
          <span className="text-muted tabular-nums">
            {month.xp}/{month.next.xp}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
          <div className="h-full rounded-full" style={{ width: `${month.xpPct * 100}%`, background: `rgb(${meta.color})` }} />
        </div>
      </div>
      <p className="text-[10px] font-semibold tracking-wide text-muted uppercase">Retos</p>
      <ul className="space-y-1">
        {month.nextChallenges.map((c) => (
          <li key={c.label} className="flex items-start gap-1.5 text-[11px]">
            {c.done ? <CheckCircle2 className="mt-px size-3.5 shrink-0 text-[rgb(var(--emerald))]" aria-label="Completado" /> : <Circle className="mt-px size-3.5 shrink-0 text-muted" aria-label="Pendiente" />}
            <span className={cn(c.done && "text-muted")}>
              {c.label}: {c.current}
              {c.unit ?? ""} / {c.target}
              {c.unit ?? ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
