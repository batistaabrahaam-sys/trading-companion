"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  Flag,
  Flame,
  Loader2,
  Plus,
  Trophy,
  UsersRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  PanelHeader,
  Skeleton,
} from "@/components/ui/panel";
import { useSocial } from "@/lib/social/account";
import {
  type Challenge,
  type Participation,
  challengeDay,
  checkinPoints,
  neededDays,
  useChallengeActions,
  useChallenges,
  useLeaderboard,
  useMyChallenges,
  activeChallenges,
} from "@/lib/social/challenges";
import { allow } from "@/lib/iglu/membership";
import { socialErrorMessage } from "@/lib/social/errors";
import { compact } from "@/lib/social/format";
import { ChallengeKindBadge, Leaderboard, ProgressBar } from "./challenge-bits";
import { ChallengeFormDialog } from "./challenge-form";

/** Today's check-in with an optional private note of what was learnt. */
export function CheckinBox({
  challenge,
  compactView,
}: {
  challenge: Challenge;
  compactView?: boolean;
}) {
  const { userId } = useSocial();
  const { checkin } = useChallengeActions(userId);
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(!compactView);
  const submit = () =>
    checkin.mutate(
      { id: challenge.id, note },
      {
        onSuccess: (r) => {
          setNote("");
          toast.success(
            r.completed
              ? `¡Reto completado! +${r.points} puntos`
              : `Check-in del día ${r.day}: +${r.points} puntos`,
          );
        },
        onError: (e) => toast.error(socialErrorMessage(e)),
      },
    );
  if (!open)
    return (
      <Button
        size="sm"
        variant="primary"
        onClick={() => setOpen(true)}
        data-testid="checkin-open"
      >
        <Check /> Check-in de hoy
      </Button>
    );
  return (
    <div className="space-y-2" data-testid="checkin-box">
      <p className="text-[12.5px] text-fg/85">{challenge.daily_prompt}</p>
      <Textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        rows={compactView ? 2 : 3}
        placeholder="Nota privada: qué hiciste o qué aprendiste hoy (opcional)"
        aria-label="Nota del check-in"
        data-testid="checkin-note"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] text-muted">
          +{checkinPoints(note)} puntos
          {note.trim().length < 40 ? " · con 40 caracteres de nota, +5" : ""}
        </span>
        <Button
          size="sm"
          variant="primary"
          disabled={checkin.isPending}
          onClick={submit}
          data-testid="checkin-submit"
        >
          {checkin.isPending ? <Loader2 className="animate-spin" /> : <Check />}{" "}
          Hacer check-in
        </Button>
      </div>
    </div>
  );
}

function MyChallengeCard({
  p,
  now,
}: {
  p: Participation & { challenge: Challenge | null };
  now: number;
}) {
  const c = p.challenge!;
  const day = challengeDay(p, now);
  const over = day > c.days;
  const doneToday = p.last_day === day;
  const need = neededDays(c.days);
  return (
    <li
      className="glass space-y-2.5 !rounded-2xl p-4"
      data-testid="my-challenge"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <Link
            href={`/app/social/challenges/${c.id}`}
            className="line-clamp-1 text-[14px] font-semibold hover:text-accent"
          >
            {c.title}
          </Link>
          <p className="text-[11.5px] text-muted">
            {over ? "Terminado" : `Día ${day} de ${c.days}`} · {p.points} pts
            {p.streak > 1 && !over ? (
              <span className="text-orange">
                {" "}
                · <Flame className="inline size-3" /> {p.streak} seguidos
              </span>
            ) : null}
          </p>
        </div>
        {p.completed_at ? (
          <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-emerald">
            <CheckCircle2 className="size-3.5" /> Completado
          </span>
        ) : null}
      </div>
      <ProgressBar
        value={p.checkins}
        max={need}
        label={`${p.checkins} de ${need} check-ins`}
      />
      <p className="text-[11.5px] text-muted">
        {p.checkins} de {need} check-ins para completarlo
      </p>
      {over ? null : doneToday ? (
        <p
          className="flex items-center gap-1.5 text-[12px] text-emerald"
          data-testid="checked-today"
        >
          <BadgeCheck className="size-4" /> Check-in de hoy hecho. Vuelve
          mañana.
        </p>
      ) : (
        <CheckinBox challenge={c} compactView />
      )}
    </li>
  );
}

function ChallengeCard({ c, joined }: { c: Challenge; joined: boolean }) {
  const { userId } = useSocial();
  const mine = useMyChallenges(userId);
  const { join } = useChallengeActions(userId);
  return (
    <li
      className="glass glass-lift relative flex flex-col gap-2 !rounded-2xl p-4"
      data-testid="challenge-card"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <ChallengeKindBadge kind={c.kind} />
        <span className="text-[11px] text-muted">{c.days} días</span>
        {c.official ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent">
            <BadgeCheck className="size-3.5" /> Oficial
          </span>
        ) : null}
      </div>
      <Link
        href={`/app/social/challenges/${c.id}`}
        className="text-[14px] leading-snug font-semibold after:absolute after:inset-0 after:content-['']"
      >
        {c.title}
      </Link>
      {c.description ? (
        <p className="line-clamp-2 text-[12.5px] text-fg/75">{c.description}</p>
      ) : null}
      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-3 text-[11.5px] text-muted">
          <span className="inline-flex items-center gap-1">
            <UsersRound className="size-3.5" /> {compact(c.participants_count)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Trophy className="size-3.5" /> {compact(c.completions_count)}
          </span>
        </span>
        <span className="relative z-10">
          {joined ? (
            <Button size="sm" variant="ghost" disabled>
              <Check /> Participas
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              disabled={join.isPending}
              onClick={() =>
                allow("challenges", 1, activeChallenges(mine.data, Date.now())) &&
                join.mutate(c.id, {
                  onSuccess: () =>
                    toast.success("Te has unido. Tu día 1 es hoy."),
                  onError: (e) => toast.error(socialErrorMessage(e)),
                })
              }
              data-testid="challenge-join"
            >
              {join.isPending ? <Loader2 className="animate-spin" /> : null}{" "}
              Unirme
            </Button>
          )}
        </span>
      </div>
    </li>
  );
}

export function ChallengesView() {
  const { userId } = useSocial();
  const [now] = useState(Date.now);
  const [creating, setCreating] = useState(false);
  const list = useChallenges();
  const mine = useMyChallenges(userId);
  const board = useLeaderboard(null, 10);
  const joined = new Set((mine.data ?? []).map((p) => p.challenge_id));
  // running first, then the finished ones of the last weeks
  const myList = [...(mine.data ?? [])].sort(
    (a, b) =>
      Number(challengeDay(a, now) > a.challenge!.days) -
      Number(challengeDay(b, now) > b.challenge!.days),
  );
  const official = (list.data ?? []).filter((c) => c.official);
  const community = (list.data ?? []).filter((c) => !c.official);

  return (
    <div className="space-y-4" data-testid="challenges">
      <GlassPanel level="subtle" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1">
            <h1 className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight">
              <Flag className="size-5 text-accent" /> Challenges
            </h1>
            <p className="mt-0.5 text-[12.5px] text-muted">
              Retos de constancia y aprendizaje con un check-in al día. Se gana
              por participar, nunca por dinero ni por resultados.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setCreating(true)}
            data-testid="challenge-new"
          >
            <Plus /> Crear reto
          </Button>
        </div>
      </GlassPanel>

      <section className="space-y-2.5">
        <h2 className="text-[14px] font-semibold">Mis retos</h2>
        {mine.isPending ? (
          <Skeleton className="h-28 rounded-2xl" />
        ) : mine.isError ? (
          <ErrorState
            message={socialErrorMessage(mine.error)}
            onRetry={() => void mine.refetch()}
          />
        ) : myList.length ? (
          <ul className="grid gap-3 sm:grid-cols-2" data-testid="my-challenges">
            {myList.map((p) => (
              <MyChallengeCard key={p.challenge_id} p={p} now={now} />
            ))}
          </ul>
        ) : (
          <div className="glass">
            <EmptyState
              compact
              icon={<Flag />}
              title="Aún no participas en ningún reto"
              description="Únete a uno oficial para empezar hoy. Puedes tener hasta 5 activos."
            />
          </div>
        )}
      </section>

      {list.isPending ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : list.isError ? (
        <ErrorState
          message={socialErrorMessage(list.error)}
          onRetry={() => void list.refetch()}
        />
      ) : (
        <>
          <section className="space-y-2.5">
            <h2 className="text-[14px] font-semibold">Retos oficiales</h2>
            <ul
              className="grid gap-3 sm:grid-cols-2"
              data-testid="official-challenges"
            >
              {official.map((c) => (
                <ChallengeCard key={c.id} c={c} joined={joined.has(c.id)} />
              ))}
            </ul>
          </section>
          <section className="space-y-2.5">
            <h2 className="text-[14px] font-semibold">De la comunidad</h2>
            {community.length ? (
              <ul
                className="grid gap-3 sm:grid-cols-2"
                data-testid="community-challenges"
              >
                {community.map((c) => (
                  <ChallengeCard key={c.id} c={c} joined={joined.has(c.id)} />
                ))}
              </ul>
            ) : (
              <p className="text-[12.5px] text-muted">
                Nadie ha creado retos todavía. Propón uno de estudio o
                disciplina.
              </p>
            )}
          </section>
        </>
      )}

      <GlassPanel level="subtle">
        <PanelHeader
          title="Clasificación de los últimos 30 días"
          icon={<Trophy />}
        />
        <p className="-mt-1 mb-3 text-[11.5px] text-muted">
          Puntos por check-ins, notas de aprendizaje y retos completados.
        </p>
        <Leaderboard
          rows={board.data}
          isPending={board.isPending}
          error={board.error}
          onRetry={() => void board.refetch()}
          emptyText="Todavía no hay check-ins este mes. El primero puede ser el tuyo."
        />
      </GlassPanel>

      <ChallengeFormDialog open={creating} onOpenChange={setCreating} />
    </div>
  );
}
