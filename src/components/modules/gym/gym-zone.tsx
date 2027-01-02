"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Activity, CalendarDays, Check, ClipboardList, Dumbbell, Flame, HeartPulse, Plus, ShieldCheck, Target, Timer, Trash2, Trophy, Repeat2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/shell/page-header";
import { GlassPanel, PanelHeader, EmptyState, PageSkeleton } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/ui/progress-ring";
import { allow } from "@/lib/iglu/membership";
import { EventCards } from "@/components/iglu/events";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useNow, useToday } from "@/lib/store/hooks";
import { computeStats, goalProgress, type GymStats } from "@/lib/gym/progress";
import { ensureProfile, deleteGoal, markGoal, updateProfile, GYM_PROFILE_ID } from "@/lib/gym/actions";
import { cardioSummary, entryName } from "@/lib/gym/catalog";
import type { GymGoal, GymProfile, GymWorkout, ISODate } from "@/types/domain";
import { PinBadge } from "@/components/ui/pin-badge";
import { minutesOf, startLive, useLive } from "@/lib/gym/live";
import { GYM_RANKS, rankInfo, rankInk } from "@/lib/gym/ranks";
import { RankFrame } from "./rank-frame";
import { PIN_META, monthEnd, monthLabel, monthOf } from "@/lib/progress/pins";
import { dayKey, formatDayKey } from "@/lib/time";
import { MuscleMap } from "./muscle-map";
import { WeeklyActivityChart } from "./gym-charts";
import { WorkoutEditor, trainedOn, draftsOf, type EditorSeed } from "./workout-editor";
import { GoalDialog } from "./goal-dialog";
import { ShareProgressButton, ShareWorkoutButton } from "@/components/modules/progress/share-dialog";
import { useMonthlyProgress } from "@/lib/progress/use-monthly";
import { RankingPanel } from "@/components/ranking/ranking-panel";
import { WaterCard } from "./water-card";
import { TargetDialog } from "./target-dialog";
import { gymMonthTarget } from "@/lib/appearance";
import { Celebration, type CelebrationData } from "./celebration";
import { WorkoutsTab, MusclesTab, StatsTab, RanksTab, ProfileTab, EXPERIENCE_LABEL, TRAINING_LABEL } from "./gym-tabs";

type Tab = "panel" | "workouts" | "muscles" | "stats" | "ranks" | "ranking" | "profile";
const TABS: { value: Tab; label: string }[] = [
  { value: "panel", label: "Panel" },
  { value: "workouts", label: "Entrenos" },
  { value: "muscles", label: "Músculos" },
  { value: "stats", label: "Estadísticas" },
  { value: "ranking", label: "Ranking" },
  { value: "ranks", label: "Pines y logros" },
  { value: "profile", label: "Perfil" },
];

export function GymZone() {
  const hydrated = useHydrated();
  const today = useToday();
  const displayName = useAppStore((s) => s.settings.displayName);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const tz = useAppStore((s) => s.settings.timezone);
  const workouts = useCollection("gymWorkouts");
  const goals = useCollection("gymGoals");
  const profile = useAppStore((s) => {
    const p = s.gymProfiles[GYM_PROFILE_ID];
    return p && !p.deletedAt ? p : null;
  });
  const [tab, setTab] = useState<Tab>("panel");
  const [editor, setEditor] = useState<EditorSeed>(null);
  const live = useLive();
  const now = useNow(20_000);

  useEffect(() => {
    if (hydrated) ensureProfile(displayName);
  }, [hydrated, displayName]);

  const stats = useMemo(() => (today ? computeStats(workouts, goals, today, weekStartsOn, tz) : null), [workouts, goals, today, weekStartsOn, tz]);

  // goals measured from the log are marked as achieved automatically
  useEffect(() => {
    if (!stats || !today) return;
    for (const g of goals) {
      if (g.achievedAt || g.kind === "custom") continue;
      if (goalProgress(g, workouts, today, weekStartsOn, tz).ratio >= 1) {
        markGoal(g.id, true);
        toast.success(`Objetivo cumplido: ${g.title}`, { description: "+100 XP" });
      }
    }
  }, [stats, goals, workouts, today, weekStartsOn, tz]);

  // level-up / rank / badge celebration, once per event (remembered in the synced profile)
  const celebration = useMemo<CelebrationData | null>(() => {
    if (!stats || !profile) return null;
    const seen = new Set(profile.celebratedAchievements);
    const achievements = stats.achievements.filter((a) => a.unlocked && !seen.has(a.id));
    const mp = stats.monthPin;
    const pin = mp.pin && !seen.has(`pin:${mp.month}:${mp.pin}`) ? { tier: mp.pin, month: mp.month } : undefined;
    const level = stats.level.level > profile.celebratedLevel ? stats.level.level : undefined;
    const r = rankInfo(stats.xp).index;
    const rank = r > 0 && !seen.has(`rank:${GYM_RANKS[r].id}`) ? r : undefined;
    if (!achievements.length && !pin && !level && !rank) return null;
    return { achievements, pin, level, rank };
  }, [stats, profile]);
  const closeCelebration = () => {
    if (!stats || !profile) return;
    updateProfile({
      celebratedLevel: Math.max(profile.celebratedLevel, stats.level.level),
      celebratedAchievements: [
        ...new Set([...profile.celebratedAchievements, ...stats.achievements.filter((a) => a.unlocked).map((a) => a.id), ...(stats.monthPin.pin ? [`pin:${stats.monthPin.month}:${stats.monthPin.pin}`] : []), ...GYM_RANKS.slice(1, rankInfo(stats.xp).index + 1).map((r) => `rank:${r.id}`)]),
      ],
    });
  };

  if (!hydrated || !stats || !today) return <PageSkeleton />;

  const open = ({ workout, template }: { workout?: GymWorkout; template?: GymWorkout }) => {
    if (workout) return setEditor({ workout });
    if (!live && trainedOn(today)) {
      toast("Ya registraste tu entreno de hoy", { description: "Solo cuenta uno por día. Si te faltó algo, edítalo en Entrenos." });
      return;
    }
    if (!live && !allow("workouts")) return;
    const how = startLive(today, template, () => draftsOf(template));
    if (how === "going" && template) toast("Ya tienes un entreno en curso", { description: "Guárdalo o descártalo para empezar otro." });
    if (how === "restarted") toast("El entreno anterior era de otro día", { description: "Lo que anotaste sigue aquí, y el tiempo empieza de nuevo hoy." });
    setEditor({});
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Gym Zone"
        title="Entrena con constancia, progresa con técnica"
        description="Registra tus entrenamientos, sigue cada grupo muscular y gana un pin nuevo cada mes."
        actions={
          <Button variant="primary" onClick={() => open({})}>
            {live ? <Timer /> : <Plus />} {live ? `Seguir entreno · ${now ? minutesOf(live, now.getTime()) : 0} min` : "Registrar entrenamiento"}
          </Button>
        }
      />

      <div className="scrollbar-none -mx-1 overflow-x-auto px-1">
        <div role="tablist" aria-label="Secciones de Gym Zone" className="glass-inset inline-flex gap-0.5 rounded-xl p-1">
          {TABS.map((t) => (
            <button
              key={t.value}
              role="tab"
              type="button"
              aria-selected={tab === t.value}
              onClick={() => setTab(t.value)}
              className={cn("relative h-8 shrink-0 rounded-lg px-3 text-[13px] font-medium whitespace-nowrap transition-colors", tab === t.value ? "text-fg" : "text-muted hover:text-fg")}
            >
              {tab === t.value && (
                <motion.span
                  layoutId="gym-tab"
                  className="absolute inset-0 rounded-lg border border-white/10 bg-white/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <span className="relative">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {tab === "panel" && <Dashboard stats={stats} profile={profile} goals={goals} workouts={workouts} today={today} weekStartsOn={weekStartsOn} onLog={open} onTab={setTab} />}
        {tab === "workouts" && <WorkoutsTab workouts={workouts} onLog={open} />}
        {tab === "muscles" && <MusclesTab stats={stats} workouts={workouts} />}
        {tab === "stats" && <StatsTab stats={stats} />}
        {tab === "ranking" && <RankingPanel area="gym" />}
        {tab === "ranks" && <RanksTab stats={stats} />}
        {tab === "profile" && profile && <ProfileTab profile={profile} />}
      </motion.div>

      <SafetyNote />
      <WorkoutEditor seed={editor} onClose={() => setEditor(null)} stats={stats} />
      <Celebration data={celebration} onClose={closeCelebration} />
    </div>
  );
}

function SafetyNote() {
  return (
    <p className="flex items-start gap-2 rounded-2xl border border-white/6 bg-white/[0.02] px-4 py-3 text-xs text-muted">
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-[rgb(var(--emerald))]" />
      <span>
        Gym Zone premia la constancia, la técnica y el progreso gradual. No busques tu máximo: elige pesos que puedas controlar en todas las repeticiones, descansa entre sesiones y consulta a un profesional si tienes dolor o
        una lesión. Tu peso corporal, altura o apariencia nunca cuentan para tus pines.
      </span>
    </p>
  );
}

/* -------------------------------- dashboard -------------------------------- */
function Dashboard({
  stats,
  profile,
  goals,
  workouts,
  today,
  weekStartsOn,
  onLog,
  onTab,
}: {
  stats: GymStats;
  profile: GymProfile | null;
  goals: GymGoal[];
  workouts: GymWorkout[];
  today: ISODate;
  weekStartsOn: 0 | 1;
  onLog: (s: { template?: GymWorkout }) => void;
  onTab: (t: Tab) => void;
}) {
  const tz = useAppStore((s) => s.settings.timezone);
  const [goalOpen, setGoalOpen] = useState(false);
  const weeklyGoal = goals.find((g) => g.kind === "weekly-workouts");
  const monthly = useAppStore((s) => s.settings.monthly);
  const [targetOpen, setTargetOpen] = useState(false);
  const history = useMonthlyProgress();
  const weekTarget = weeklyGoal?.target ?? monthly.gymPerWeek;
  const daysInMonth = Number(monthEnd(stats.monthPin.month).slice(8));
  const monthTarget = gymMonthTarget(monthly, daysInMonth);
  const { monthPin: mp, level } = stats;
  const pinColor = mp.pin ? PIN_META[mp.pin].color : "var(--emerald)";
  const month = monthLabel(mp.month, { year: false });
  const name = profile?.username || "Atleta";
  const rank = rankInfo(stats.xp);
  // the panel starts from zero every month; the level, the XP and the achievements stay
  const ms = useMemo(
    () =>
      computeStats(
        workouts.filter((w) => monthOf(w.date) === mp.month),
        [],
        today,
        weekStartsOn,
        tz,
      ),
    [workouts, mp.month, today, weekStartsOn, tz],
  );
  const worked = useMemo(() => ms.muscles.map((m) => ({ ...m, setsRecent: m.sets })), [ms]);
  const recentUnlocked = stats.achievements.filter((a) => a.unlocked).slice(-4).reverse();
  const exerciseNames = [...stats.exerciseHistory.values()].map((h) => h.name);
  const sortedGoals = [...goals].sort((a, b) => Number(!!a.achievedAt) - Number(!!b.achievedAt) || b.createdAt.localeCompare(a.createdAt));

  return (
    <div className="space-y-5">
      {/* hero: profile, level, monthly pin */}
      <GlassPanel className="ios-flat relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-20 size-80 rounded-full blur-3xl" style={{ background: `rgb(${pinColor} / 0.18)` }} aria-hidden />
        <div className="pointer-events-none absolute -bottom-28 -left-10 size-72 rounded-full bg-[rgb(var(--emerald)/0.12)] blur-3xl" aria-hidden />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <RankFrame rank={rank.index} size={128} className="-ml-1">
              <PinBadge tier={mp.pin ?? "bronze"} locked={!mp.pin} icon={Dumbbell} size={80} label={mp.pin ? `Pin de ${month}: ${PIN_META[mp.pin].name}` : `Sin pin en ${month} todavía`} />
            </RankFrame>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold tracking-[0.16em] uppercase" style={{ color: `rgb(${pinColor})` }}>
                {mp.pin ? `Pin ${PIN_META[mp.pin].name} · ${month}` : `Pin de ${month}: entrena para ganarlo`}
              </p>
              <h2 className="truncate font-display text-2xl font-semibold tracking-tight">{name}</h2>
              <p className="text-xs text-muted">
                {profile ? `${EXPERIENCE_LABEL[profile.experience]} · ${TRAINING_LABEL[profile.trainingType]}` : "Completa tu perfil"}
              </p>
              <div className="mt-3 max-w-md">
                <button type="button" onClick={() => onTab("ranks")} className="mb-2 flex flex-wrap items-baseline gap-x-2 text-left text-xs" data-testid="gym-rank">
                  <span className="font-display text-sm font-semibold" style={{ color: rankInk(rank.rank) }}>
                    Rango {rank.rank.name}
                  </span>
                  <span className="text-muted tabular-nums">{rank.next ? `${rank.left.toLocaleString("es")} XP para ${rank.next.name}` : "El rango más alto"}</span>
                </button>
                <div className="mb-1 flex items-baseline justify-between text-xs">
                  <span className="font-semibold">Nivel {level.level}</span>
                  <span className="text-muted tabular-nums">
                    {level.into} / {level.needed} XP
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/8" role="progressbar" aria-label={`Progreso al nivel ${level.level + 1}`} aria-valuenow={Math.round(level.pct * 100)} aria-valuemin={0} aria-valuemax={100}>
                  <motion.div className="h-full rounded-full bg-[rgb(var(--emerald))]" initial={{ width: 0 }} animate={{ width: `${level.pct * 100}%` }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} />
                </div>
                <p className="mt-1.5 text-[11px] text-muted">
                  {stats.xp} XP en total · {mp.xp} XP este mes
                  {mp.next ? (mp.next.xp > mp.xp ? ` · ${mp.next.xp - mp.xp} XP para ${PIN_META[mp.next.id].name}` : ` · Completa los retos para ${PIN_META[mp.next.id].name}`) : " · Pin máximo del mes"}
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-col items-center gap-3">
            <div className="grid grid-cols-4 gap-2 sm:gap-6">
              <Ring value={ms.thisWeek / weekTarget} label="Esta semana" big={`${ms.thisWeek}/${weekTarget}`} />
              <Ring value={mp.workouts / monthTarget} label="Este mes" big={`${mp.workouts}/${monthTarget}`} color="rgb(var(--accent))" />
              <Ring value={(ms.techniqueRecent ?? 0) / 5} label="Técnica del mes" big={ms.techniqueRecent != null ? ms.techniqueRecent.toFixed(1) : "—"} color="rgb(var(--cyan))" />
              <Ring value={Math.min(1, ms.weekStreak / 4)} label="Semanas seguidas" big={String(ms.weekStreak)} color="rgb(246 196 70)" />
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="glass" onClick={() => setTargetOpen(true)} data-testid="gym-target">
                <Target /> Mi meta: {weekTarget} por semana · {monthTarget} al mes
              </Button>
              {history?.[0] ? <ShareProgressButton month={history[0]} kind="gym" /> : null}
            </div>
            <TargetDialog open={targetOpen} onOpenChange={setTargetOpen} weeklyGoal={weeklyGoal} daysInMonth={daysInMonth} />
          </div>
        </div>
      </GlassPanel>

      <EventCards area="gym" />

      {/* stat tiles */}
      <WaterCard today={today} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile icon={<Dumbbell />} label={`Entrenamientos de ${month}`} value={mp.workouts} />
        <Tile icon={<ClipboardList />} label="Series registradas" value={ms.sets} />
        <Tile icon={<Activity />} label="Repeticiones" value={ms.reps} />
        <Tile icon={<HeartPulse />} label="Mejoras con buena técnica" value={mp.improvements} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        {/* last workout */}
        <GlassPanel>
          <PanelHeader title="Último entrenamiento" icon={<CalendarDays />} />
          {ms.lastWorkout ? (
            <div className="space-y-3">
              <div>
                <p className="font-display text-lg font-semibold">{ms.lastWorkout.title}</p>
                <p className="text-xs text-muted">
                  {ms.lastWorkout.date}
                  {ms.lastWorkout.durationMin ? ` · ${ms.lastWorkout.durationMin} min` : ""} · {ms.lastWorkout.exercises.length} ejercicios
                </p>
              </div>
              <ul className="space-y-1.5">
                {ms.lastWorkout.exercises.slice(0, 5).map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="truncate">{entryName(e)}</span>
                    <span className="shrink-0 text-xs text-muted tabular-nums">
                      {e.muscle === "cardio" ? (
                        cardioSummary(e)
                      ) : e.sets.length ? (
                        <>
                          {e.sets.length}×{Math.round(e.sets.reduce((a, s) => a + s.reps, 0) / e.sets.length)}
                          {e.sets.some((s) => s.weightKg) ? ` · ${Math.max(...e.sets.map((s) => s.weightKg ?? 0))} kg` : ""}
                        </>
                      ) : (
                        "—"
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                <ShareWorkoutButton workout={ms.lastWorkout} variant="glass" />
                <Button size="sm" variant="glass" onClick={() => onLog({ template: ms.lastWorkout! })}>
                  <Repeat2 /> Repetir rutina
                </Button>
              </div>
            </div>
          ) : (
            <EmptyState compact icon={<Dumbbell />} title={`Aún no entrenaste en ${month}`} description="Registra el primero del mes para ganar XP y tu pin." action={<Button size="sm" variant="primary" onClick={() => onLog({})}>Registrar</Button>} />
          )}
        </GlassPanel>

        {/* muscles */}
        <GlassPanel>
          <PanelHeader
            title="Grupos trabajados"
            subtitle={`En ${month}`}
            icon={<Flame />}
            action={
              <Button size="sm" variant="ghost" onClick={() => onTab("muscles")}>
                Ver detalle
              </Button>
            }
          />
          <MuscleMap muscles={worked} compact period={month} />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {worked
              .filter((m) => m.setsRecent > 0)
              .map((m) => (
                <span key={m.id} className="rounded-full border border-[rgb(var(--emerald)/0.3)] bg-[rgb(var(--emerald)/0.08)] px-2 py-0.5 text-[11px]">
                  {m.label} · {m.setsRecent}
                </span>
              ))}
          </div>
        </GlassPanel>

        {/* goals */}
        <GlassPanel>
          <PanelHeader
            title="Objetivos"
            icon={<Target />}
            action={
              <Button size="sm" variant="ghost" onClick={() => setGoalOpen(true)} aria-label="Nuevo objetivo">
                <Plus /> Nuevo
              </Button>
            }
          />
          {!sortedGoals.length ? (
            <EmptyState compact icon={<Target />} title="Sin objetivos" description="Ponte metas personales: constancia, repeticiones o técnica." />
          ) : (
            <ul className="space-y-3">
              {sortedGoals.slice(0, 6).map((g) => {
                const p = goalProgress(g, workouts, today, weekStartsOn, tz);
                const done = !!g.achievedAt;
                return (
                  <li key={g.id} className="group">
                    <div className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() => g.kind === "custom" && markGoal(g.id, !done)}
                        disabled={g.kind !== "custom"}
                        className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border", done ? "border-[rgb(var(--emerald))] bg-[rgb(var(--emerald))] text-black" : "border-white/20")}
                        aria-label={done ? `Cumplido: ${g.title}` : g.kind === "custom" ? `Marcar como cumplido: ${g.title}` : `Pendiente: ${g.title}`}
                      >
                        {done && <Check className="size-3.5" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={cn("text-[13px] font-medium", done && "text-muted line-through")}>{g.title}</p>
                        <p className="text-[11px] text-muted">{done ? `Cumplido el ${formatDayKey(dayKey(new Date(g.achievedAt!), tz))}` : p.label}</p>
                        {!done && g.kind !== "custom" && (
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                            <div className="h-full rounded-full bg-[rgb(var(--emerald))]" style={{ width: `${p.ratio * 100}%` }} />
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          deleteGoal(g.id);
                          toast.success("Objetivo eliminado");
                        }}
                        className="grid size-7 shrink-0 place-items-center rounded-lg text-muted opacity-100 hover:text-danger sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                        aria-label={`Eliminar objetivo ${g.title}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </GlassPanel>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <GlassPanel>
          <PanelHeader title="Actividad semanal" subtitle="Entrenamientos por semana · últimas 12" icon={<Activity />} />
          {stats.workouts ? <WeeklyActivityChart weekly={stats.weekly} /> : <EmptyState compact icon={<Activity />} title="Sin actividad todavía" />}
        </GlassPanel>
        <GlassPanel>
          <PanelHeader
            title="Logros desbloqueados"
            subtitle={`${stats.achievements.filter((a) => a.unlocked).length} de ${stats.achievements.length}`}
            icon={<Trophy />}
            action={
              <Button size="sm" variant="ghost" onClick={() => onTab("ranks")}>
                Ver todos
              </Button>
            }
          />
          {recentUnlocked.length ? (
            <ul className="space-y-2">
              {recentUnlocked.map((a) => (
                <li key={a.id} className="glass-inset flex items-center gap-3 rounded-xl px-3 py-2">
                  <Trophy className="size-4 shrink-0 text-[rgb(246,196,70)]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{a.title}</p>
                    <p className="truncate text-[11px] text-muted">{a.description}</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState compact icon={<Trophy />} title="Tu primer logro te espera" description="Registra un entrenamiento para desbloquear «Primer paso»." />
          )}
        </GlassPanel>
      </div>

      <GoalDialog open={goalOpen} onOpenChange={setGoalOpen} exercises={exerciseNames} />
    </div>
  );
}

function Ring({ value, label, big, color = "rgb(var(--emerald))" }: { value: number; label: string; big: string; color?: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <ProgressRing value={value} size={72} stroke={6} color={color}>
        <span className="font-display text-base font-semibold tabular-nums">{big}</span>
      </ProgressRing>
      <span className="text-center text-[11px] text-muted">{label}</span>
    </div>
  );
}

function Tile({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <GlassPanel className="flex items-center gap-3 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/8 bg-[rgb(var(--emerald)/0.1)] text-[rgb(var(--emerald))] [&_svg]:size-4.5">{icon}</span>
      <div className="min-w-0">
        <p className="font-display text-xl font-semibold tabular-nums">{value.toLocaleString("es")}</p>
        <p className="truncate text-[11px] text-muted">{label}</p>
      </div>
    </GlassPanel>
  );
}
