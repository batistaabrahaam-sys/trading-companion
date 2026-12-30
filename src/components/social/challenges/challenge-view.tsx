"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  EyeOff,
  Flag,
  Flame,
  Link2,
  Loader2,
  LogOut,
  Trash2,
  Trophy,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  PanelHeader,
  Skeleton,
} from "@/components/ui/panel";
import { ConfirmDialog } from "@/components/modules/settings/appearance-ui";
import { useSocial } from "@/lib/social/account";
import {
  type Challenge,
  type Participation,
  challengeDay,
  neededDays,
  useChallenge,
  useChallengeActions,
  useLeaderboard,
  useMyCheckins,
  useMyParticipation,
  activeChallenges,
  useMyChallenges,
} from "@/lib/social/challenges";
import { allow } from "@/lib/iglu/membership";
import { socialErrorMessage } from "@/lib/social/errors";
import { compact } from "@/lib/social/format";
import { cn } from "@/lib/utils";
import { ReportDialog } from "../report-dialog";
import { SafetyNote } from "../safety-note";
import { ChallengeKindBadge, Leaderboard, ProgressBar } from "./challenge-bits";
import { CheckinBox } from "./challenges-view";

function DaysGrid({
  c,
  p,
  now,
}: {
  c: Challenge;
  p: Participation;
  now: number;
}) {
  const { userId } = useSocial();
  const checkins = useMyCheckins(c.id, userId, true);
  const today = challengeDay(p, now);
  const done = new Map((checkins.data ?? []).map((k) => [k.day, k]));
  const [open, setOpen] = useState<number | null>(null);
  const note = open ? done.get(open)?.note : undefined;
  return (
    <div className="space-y-2">
      <ol
        className="grid grid-cols-7 gap-1.5"
        aria-label="Días del reto"
        data-testid="days-grid"
      >
        {Array.from({ length: c.days }, (_, i) => i + 1).map((d) => {
          const k = done.get(d);
          const state = k
            ? "done"
            : d === today
              ? "today"
              : d < today
                ? "missed"
                : "future";
          return (
            <li key={d}>
              <button
                type="button"
                disabled={!k?.note}
                onClick={() => setOpen(open === d ? null : d)}
                aria-label={`Día ${d}: ${
                  state === "done"
                    ? "hecho"
                    : state === "today"
                      ? "hoy"
                      : state === "missed"
                        ? "sin check-in"
                        : "pendiente"
                }`}
                className={cn(
                  "grid aspect-square w-full place-items-center rounded-xl border text-[12px] font-semibold tabular-nums transition",
                  state === "done" && "border-accent/40 bg-accent/20 text-fg",
                  state === "today" && "border-accent/60 text-accent",
                  state === "missed" && "border-white/6 text-muted/60",
                  state === "future" && "border-white/8 text-muted",
                  open === d && "ring-2 ring-accent/50",
                )}
                data-state={state}
              >
                {k ? <CheckCircle2 className="size-4" /> : d}
              </button>
            </li>
          );
        })}
      </ol>
      {note ? (
        <p className="glass-inset rounded-xl px-3 py-2 text-[12.5px] text-fg/85">
          <span className="text-muted">Tu nota del día {open}:</span> {note}
        </p>
      ) : (
        <p className="text-[11px] text-muted">
          Toca un día con check-in para ver tu nota. Las notas solo las ves tú.
        </p>
      )}
    </div>
  );
}

export function ChallengeView({ id }: { id: string }) {
  const { userId } = useSocial();
  const router = useRouter();
  const q = useChallenge(id);
  const mine = useMyParticipation(id, userId);
  const board = useLeaderboard(id, 20);
  const { join, leave, remove } = useChallengeActions(userId);
  const all = useMyChallenges(userId);
  const [now] = useState(Date.now);
  const [report, setReport] = useState(false);
  const [confirm, setConfirm] = useState<"leave" | "delete" | null>(null);
  const fail = (e: unknown) => toast.error(socialErrorMessage(e));

  if (q.isPending || mine.isPending)
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-52 rounded-3xl" />
      </div>
    );
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  const c = q.data;
  if (!c)
    return (
      <div className="glass">
        <EmptyState
          icon={<Flag />}
          title="Este reto no está disponible"
          description="Puede que se haya eliminado."
          action={
            <Button size="sm" variant="ghost" asChild>
              <Link href="/app/social/challenges">Ver retos</Link>
            </Button>
          }
        />
      </div>
    );
  const p = mine.data;
  const own = c.created_by === userId;
  const day = p ? challengeDay(p, now) : 0;
  const over = !!p && day > c.days;
  const need = neededDays(c.days);

  return (
    <div className="space-y-4" data-testid="challenge-view">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/app/social/challenges">
          <ArrowLeft /> Challenges
        </Link>
      </Button>
      <section className="glass space-y-3.5 !rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <ChallengeKindBadge kind={c.kind} />
          <span className="text-[11.5px] text-muted">{c.days} días</span>
          {c.official ? (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-accent">
              <BadgeCheck className="size-3.5" /> Oficial
            </span>
          ) : null}
          <Menu
            className="ml-auto"
            testId="challenge-menu"
            items={[
              {
                label: "Copiar enlace",
                icon: <Link2 />,
                onSelect: () =>
                  void navigator.clipboard
                    ?.writeText(
                      `${window.location.origin}/app/social/challenges/${c.id}`,
                    )
                    .then(() => toast.success("Enlace copiado"))
                    .catch(() => toast.error("No se pudo copiar el enlace")),
              },
              {
                label: "Abandonar el reto",
                icon: <LogOut />,
                hidden: !p,
                onSelect: () => setConfirm("leave"),
                testId: "challenge-leave",
              },
              {
                label: "Eliminar reto",
                icon: <Trash2 />,
                danger: true,
                hidden: !own || c.official,
                onSelect: () => setConfirm("delete"),
              },
              {
                label: "Denunciar",
                icon: <Flag />,
                hidden: own || c.official,
                onSelect: () => setReport(true),
              },
            ]}
          />
        </div>
        <h1
          className="font-display text-xl leading-snug font-semibold tracking-tight"
          data-testid="challenge-title"
        >
          {c.title}
        </h1>
        {c.hidden ? (
          <p className="flex items-center gap-1.5 rounded-xl bg-orange/10 px-3 py-2 text-[12px] text-orange">
            <EyeOff className="size-4" /> Oculto tras varias denuncias. Solo tú
            y el equipo de moderación lo veis.
          </p>
        ) : null}
        <SafetyNote flags={c.flags} />
        {c.description ? (
          <p className="text-[14px] leading-relaxed whitespace-pre-wrap text-fg/85">
            {c.description}
          </p>
        ) : null}
        <div className="glass-inset rounded-2xl px-3.5 py-2.5">
          <p className="text-[11px] font-semibold tracking-wide text-muted uppercase">
            Cada día
          </p>
          <p className="mt-0.5 text-[13.5px]">{c.daily_prompt}</p>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1.5">
            <UsersRound className="size-4" /> {compact(c.participants_count)}{" "}
            {c.participants_count === 1 ? "participante" : "participantes"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Trophy className="size-4" /> {compact(c.completions_count)} lo han
            completado
          </span>
          <span>
            Se completa con {need} de {c.days} días
          </span>
        </div>
        {!p ? (
          <Button
            variant="primary"
            disabled={join.isPending}
            onClick={() =>
              allow("challenges", 1, activeChallenges(all.data, Date.now())) &&
              join.mutate(c.id, {
                onSuccess: () =>
                  toast.success("Te has unido. Tu día 1 es hoy."),
                onError: fail,
              })
            }
            data-testid="challenge-join"
          >
            {join.isPending ? <Loader2 className="animate-spin" /> : null}{" "}
            Unirme al reto
          </Button>
        ) : null}
      </section>

      {p ? (
        <GlassPanel
          level="subtle"
          className="space-y-3"
          data-testid="my-progress"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h2 className="text-[14px] font-semibold">Tu progreso</h2>
            <span className="text-[12px] text-muted">
              {over ? "Terminado" : `Día ${day} de ${c.days}`} · {p.points} pts
              · mejor racha {p.best_streak}
            </span>
            {p.streak > 1 && !over ? (
              <span className="inline-flex items-center gap-1 text-[12px] text-orange">
                <Flame className="size-3.5" /> {p.streak} días seguidos
              </span>
            ) : null}
            {p.completed_at ? (
              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-emerald">
                <CheckCircle2 className="size-3.5" /> Completado
              </span>
            ) : null}
          </div>
          <ProgressBar
            value={p.checkins}
            max={need}
            label={`${p.checkins} de ${need} check-ins`}
          />
          <DaysGrid c={c} p={p} now={now} />
          {over ? (
            <p className="text-[12.5px] text-muted">
              Este reto ya terminó para ti.{" "}
              {p.completed_at
                ? "¡Buen trabajo!"
                : "Puedes unirte a otro cuando quieras."}
            </p>
          ) : p.last_day === day ? (
            <p
              className="flex items-center gap-1.5 text-[12.5px] text-emerald"
              data-testid="checked-today"
            >
              <BadgeCheck className="size-4" /> Check-in de hoy hecho. Vuelve
              mañana.
            </p>
          ) : (
            <CheckinBox challenge={c} />
          )}
        </GlassPanel>
      ) : null}

      <GlassPanel level="subtle">
        <PanelHeader title="Clasificación del reto" icon={<Trophy />} />
        <Leaderboard
          rows={board.data}
          isPending={board.isPending}
          error={board.error}
          onRetry={() => void board.refetch()}
          emptyText="Aún nadie ha hecho check-in en este reto."
        />
      </GlassPanel>

      <ReportDialog
        open={report}
        onOpenChange={setReport}
        target="challenge"
        id={c.id}
      />
      <ConfirmDialog
        open={confirm === "leave"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="¿Abandonar el reto?"
        description="Se borran tu progreso y tus notas de este reto. Las insignias que ya ganaste se quedan."
        confirmLabel="Abandonar"
        danger
        onConfirm={() =>
          leave.mutate(c.id, {
            onSuccess: () => toast.success("Has abandonado el reto"),
            onError: fail,
          })
        }
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onOpenChange={(v) => !v && setConfirm(null)}
        title="¿Eliminar este reto?"
        description="Solo se puede eliminar mientras nadie más participa."
        confirmLabel="Eliminar"
        danger
        onConfirm={() =>
          remove.mutate(c.id, {
            onSuccess: () => {
              toast.success("Reto eliminado");
              router.replace("/app/social/challenges");
            },
            onError: fail,
          })
        }
      />
    </div>
  );
}
