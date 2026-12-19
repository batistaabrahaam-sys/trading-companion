"use client";

import Link from "next/link";
import {
  Award,
  BookOpenText,
  CheckCircle2,
  Flame,
  FlaskConical,
  NotebookPen,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { ErrorState, Skeleton } from "@/components/ui/panel";
import {
  BADGE_INFO,
  type Badge,
  type ChallengeKind,
  KIND_LABEL,
  type LeaderRow,
} from "@/lib/social/challenges";
import { socialErrorMessage } from "@/lib/social/errors";
import { profileHref } from "@/lib/social/format";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";

const KIND_ICON: Record<ChallengeKind, typeof NotebookPen> = {
  journal: NotebookPen,
  study: BookOpenText,
  backtesting: FlaskConical,
  discipline: ShieldCheck,
};

export function ChallengeKindBadge({ kind }: { kind: ChallengeKind }) {
  const Icon = KIND_ICON[kind];
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10.5px] font-semibold text-fg/80">
      <Icon className="size-3" /> {KIND_LABEL[kind]}
    </span>
  );
}

export function ProgressBar({
  value,
  max,
  label,
}: {
  value: number;
  max: number;
  label: string;
}) {
  const pct = Math.min(100, Math.round((value / Math.max(max, 1)) * 100));
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div
        className="h-full rounded-full bg-accent transition-[width] duration-500"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Participation ranking: points from check-ins and notes, never money or results. */
export function Leaderboard({
  rows,
  isPending,
  error,
  onRetry,
  emptyText,
}: {
  rows: LeaderRow[] | undefined;
  isPending: boolean;
  error: unknown;
  onRetry: () => void;
  emptyText: string;
}) {
  if (isPending)
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 rounded-xl" />
        ))}
      </div>
    );
  if (error)
    return <ErrorState message={socialErrorMessage(error)} onRetry={onRetry} />;
  if (!rows?.length)
    return <p className="text-[12.5px] text-muted">{emptyText}</p>;
  return (
    <ol className="space-y-1" data-testid="leaderboard">
      {rows.map((r, i) => (
        <li
          key={r.user_id}
          data-gap={r.rank > i + 1 ? "" : undefined}
          className={cn(
            "flex items-center gap-2.5 rounded-xl px-2 py-1.5",
            // the viewer's own row, after a gap when they are outside the top
            r.rank > i + 1 && "mt-2 border-t border-dashed border-white/10",
            r.is_me ? "bg-accent/10" : "hover:bg-white/[0.03]",
          )}
          data-testid="leader-row"
          data-me={r.is_me || undefined}
        >
          <span
            className={cn(
              "w-5 text-center text-[12px] font-semibold tabular-nums",
              r.rank === 1 ? "text-orange" : "text-muted",
            )}
          >
            {r.rank}
          </span>
          <Link
            href={profileHref(r.username)}
            className="flex min-w-0 flex-1 items-center gap-2"
          >
            <Avatar
              profile={{
                id: r.user_id,
                username: r.username,
                display_name: r.display_name,
                avatar_path: r.avatar_path,
              }}
              size={26}
            />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium">
                {r.display_name}
                {r.is_me ? <span className="text-muted"> (tú)</span> : null}
              </span>
              <span className="block text-[11px] text-muted">
                {r.checkins} {r.checkins === 1 ? "check-in" : "check-ins"}
                {r.completed ? " · completado" : ""}
              </span>
            </span>
          </Link>
          {r.completed ? (
            <CheckCircle2
              className="size-4 text-emerald"
              aria-label="Completado"
            />
          ) : null}
          <span className="text-[12.5px] font-semibold tabular-nums">
            {r.points} pts
          </span>
        </li>
      ))}
    </ol>
  );
}

const BADGE_ICON: Record<string, typeof Award> = {
  reto_completado: Trophy,
  constancia_7: Flame,
};

export function BadgeChip({ b }: { b: Badge }) {
  const info = BADGE_INFO[b.badge] ?? { title: b.label || b.badge, hint: "" };
  const Icon = BADGE_ICON[b.badge] ?? Award;
  const body = (
    <>
      <span className="grid size-7 place-items-center rounded-full bg-orange/15 text-orange">
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[12px] font-semibold">
          {info.title}
        </span>
        <span className="block truncate text-[10.5px] text-muted">
          {b.badge === "reto_completado" ? b.label : info.hint}
        </span>
      </span>
    </>
  );
  const cls =
    "flex max-w-[15rem] items-center gap-2 rounded-2xl border border-white/8 bg-white/[0.03] py-1.5 pr-3 pl-1.5";
  return b.badge === "reto_completado" && b.source_id ? (
    <Link
      href={`/app/social/challenges/${b.source_id}`}
      className={cn(cls, "hover:border-orange/30")}
      title={info.hint}
      data-testid="badge"
    >
      {body}
    </Link>
  ) : (
    <span className={cls} title={info.hint} data-testid="badge">
      {body}
    </span>
  );
}
