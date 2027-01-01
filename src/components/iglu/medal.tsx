"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FIRST_MEDAL, loadMedalReviews, periodLabel, periodOf, reportProgress, useMedals, useStanding } from "@/lib/medals";
import { addMonths, monthLabel, type MonthKey } from "@/lib/progress/pins";
import { useMonthlyProgress } from "@/lib/progress/use-monthly";
import { canAdmin, useMyRole } from "@/lib/roles";
import { useToday } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { GlassPanel } from "@/components/ui/panel";

export function MedalArt({ size, alt = "" }: { size: number; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/iglu/medal.webp" alt={alt} width={size} height={size} loading="lazy" draggable={false} className="shrink-0 drop-shadow-[0_10px_24px_rgb(0_0_0/0.35)]" style={{ width: size, height: size }} />;
}

/** Tells the database how the month goes, and shows a medal the first time it is seen. */
export function MedalHost() {
  const cloud = useSyncStatus((s) => s.mode === "cloud" && s.state === "idle" && !!s.lastSyncedAt);
  const email = useSyncStatus((s) => s.email);
  const today = useToday();
  const history = useMonthlyProgress();
  const sent = useRef<Record<string, string>>({});
  const now = history?.[0];
  // the last month can still change during its three days more
  const last = today && Number(today.slice(8)) <= 3 ? history?.[1] : undefined;
  const pct = (m: typeof now) => (m ? Math.round((m.score ?? 0) * 100) : 0);
  const did = (m: NonNullable<typeof now>) => m.areas.reduce((n, x) => n + x.done, 0);
  const a = now && now.month >= FIRST_MEDAL ? `${now.month}:${pct(now)}:${did(now)}` : null;
  const b = last && last.month >= FIRST_MEDAL ? `${last.month}:${pct(last)}:${did(last)}` : null;

  useEffect(() => {
    if (!cloud || !email) return;
    // after a pause, so that ticking five tasks is one message and the tasks are already in the cloud
    const t = setTimeout(async () => {
      for (const key of [b, a]) {
        if (!key) continue;
        const [month, score] = key.split(":");
        if (sent.current[email + month] === key) continue;
        sent.current[email + month] = key;
        if (!(await reportProgress(month, Number(score)).catch(() => false))) delete sent.current[email + month];
      }
    }, 4000);
    return () => clearTimeout(t);
  }, [cloud, email, a, b]);

  return <NewMedal />;
}

const SEEN = "tc-medal-seen";
function NewMedal() {
  const medal = useMedals(null)[0];
  const [closed, setClosed] = useState<string | null>(null);
  if (!medal || closed === medal.period || localStorage.getItem(SEEN) === medal.period) return null;
  const close = () => {
    localStorage.setItem(SEEN, medal.period);
    setClosed(medal.period);
  };
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent title="Ganaste la medalla de Penguin" description={`El mejor progreso de ${periodLabel(medal.period)}.`}>
        <div className="flex flex-col items-center gap-4 pb-2 text-center" data-testid="new-medal">
          <MedalArt size={240} alt="Medalla de oro cromado con el pingüino de Penguin" />
          <p className="font-display text-3xl font-semibold tabular-nums">{Math.round(medal.score)}%</p>
          <p className="max-w-xs text-sm text-muted">Tu medalla se queda en tu perfil y en Mi progreso. También ganaste una semana de Iglu Member, que ya está activa.</p>
          <Button variant="primary" onClick={close}>
            Entendido
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** In Mi progreso: how the two months go and the medals won. */
export function MedalPanel({ now }: { now: MonthKey }) {
  const cloud = useSyncStatus((s) => s.mode === "cloud");
  const history = useMonthlyProgress();
  const period = periodOf(now);
  const standing = useStanding(period);
  const won = useMedals(null);
  if (!cloud || now < FIRST_MEDAL) return null;
  const months = [period, addMonths(period, 1)];
  const score = (m: MonthKey) => history?.find((h) => h.month === m)?.score ?? null;
  const left = standing ? standing.need - standing.done : 0;
  return (
    <GlassPanel className="overflow-hidden" data-testid="medal-panel" aria-label="Medalla de Penguin">
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-7">
        <MedalArt size={148} />
        <div className="min-w-0 flex-1 text-center sm:text-left">
          <p className="text-[11px] font-semibold tracking-[0.16em] text-[rgb(226_168_58)] uppercase">Medalla de Penguin</p>
          <h2 className="font-display text-xl font-semibold first-letter:uppercase">{periodLabel(period)}</h2>
          <p className="mt-1 text-sm text-muted">La gana quien tenga el mejor promedio de los dos meses, con una semana de Iglu Member.</p>
          <dl className="mt-4 grid grid-cols-3 gap-2">
            {months.map((m) => (
              <Cell key={m} label={monthLabel(m, { year: false })} value={m > now ? "—" : `${Math.round((score(m) ?? 0) * 100)}%`} />
            ))}
            <Cell label="Tu puesto" value={standing?.place ? `${standing.place} de ${standing.of}` : "—"} />
          </dl>
          {standing && (
            <p className="mt-3 text-xs text-muted">
              {left > 0 ? `Para ganarla necesitas ${standing.need} días distintos con algo nuevo. Llevas ${standing.done}.` : `Ya cumples los ${standing.need} días distintos con algo nuevo.`} Solo cuenta lo que registras en su momento, y el equipo revisa al ganador.
            </p>
          )}
          <Waiting />
        </div>
      </div>
      {won.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-4 border-t border-white/6 pt-4" aria-label="Medallas ganadas">
          {won.map((m) => (
            <li key={m.period} className="flex items-center gap-2.5">
              <MedalArt size={44} />
              <span className="text-xs">
                <span className="block font-medium first-letter:uppercase">{periodLabel(m.period)}</span>
                <span className="text-muted">Promedio de {Math.round(m.score)}%</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </GlassPanel>
  );
}

/** Only for the founding team, when a medal waits for them. */
function Waiting() {
  const admin = canAdmin(useMyRole());
  const [wait, setWait] = useState(false);
  useEffect(() => {
    if (admin) loadMedalReviews().then((l) => setWait(l.some((r) => r.status === "review")), () => {});
  }, [admin]);
  if (!admin || !wait) return null;
  return (
    <Button asChild size="sm" variant="primary" className="mt-3">
      <Link href="/app/admin">Hay una medalla por entregar</Link>
    </Button>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="glass-inset flex flex-col-reverse rounded-xl px-2 py-2.5 text-center">
      <dt className="truncate text-[11px] text-muted first-letter:uppercase">{label}</dt>
      <dd className="font-display text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

/** On a profile of Social Hub. */
export function ProfileMedals({ id }: { id: string }) {
  const won = useMedals(id);
  if (!won.length) return null;
  return (
    <div className="mt-3 flex items-center gap-2.5" data-testid="profile-medals">
      <MedalArt size={44} alt="Medalla de Penguin" />
      <p className="text-[13px]">
        <span className="block font-medium">{won.length === 1 ? "Medalla de Penguin" : `${won.length} medallas de Penguin`}</span>
        <span className="text-xs text-muted first-letter:uppercase">{periodLabel(won[0].period)}</span>
      </p>
    </div>
  );
}
