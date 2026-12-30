"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock3, ImagePlus, Lock, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { isTrained } from "@/lib/gym/progress";
import { MISSION, claimPictures, decideClaim, loadClaims, myClaim, sendClaim, type Claim, type ClaimRow } from "@/lib/iglu/mission";
import { useMyAccount } from "@/lib/roles";
import type { GymWorkout, ISODate } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GlassPanel } from "@/components/ui/panel";

/** The mission in Gym Zone: how many workouts there are and, with ten, the request with the screenshots. */
export function MissionCard({ workouts, today }: { workouts: GymWorkout[]; today: ISODate }) {
  const account = useMyAccount();
  const [claim, setClaim] = useState<Claim | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const known = account !== null;
  useEffect(() => {
    if (!known) return;
    let gone = false;
    myClaim().then(
      (c) => !gone && setClaim(c),
      () => {},
    );
    return () => {
      gone = true;
    };
  }, [known]);

  // without an answer from the account there is no prize to ask for
  if (!known || claim === undefined || today >= MISSION.lastDay) return null;
  const n = workouts.filter((w) => w.date.startsWith(MISSION.month) && w.date <= today && isTrained(w)).length;
  const soon = today < MISSION.month;
  const over = today > `${MISSION.month}-31`;
  const done = n >= MISSION.target;
  if (over && !done && !claim) return null;
  const text =
    claim?.status === "approved"
      ? "Misión cumplida. Tu semana de Iglu Member está activada."
      : claim?.status === "pending"
        ? "Recibimos tus capturas. El equipo las revisa antes de activar tu semana."
        : claim?.status === "rejected"
          ? `No pudimos aprobarla${claim.note ? `: ${claim.note}` : ""}. Puedes enviar otras capturas.`
          : done
            ? "Ya tienes tus 10 entrenos. Envía las capturas para que el equipo active tu semana."
            : soon
              ? "Empieza el 1 de enero. Registra 10 entrenos durante el mes y gana una semana de Iglu Member."
              : "Registra 10 entrenos en enero y gana una semana de Iglu Member.";
  return (
    <GlassPanel className="relative overflow-hidden" data-testid="mission">
      <div className="pointer-events-none absolute -top-20 -right-10 size-60 rounded-full bg-[rgb(246_196_70/0.16)] blur-3xl" aria-hidden />
      <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-[rgb(246_196_70/0.35)] bg-[rgb(246_196_70/0.12)] text-[rgb(246_196_70)]">
          {claim?.status === "approved" ? <CheckCircle2 /> : claim?.status === "pending" ? <Clock3 /> : <Trophy />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-[rgb(246_196_70)] uppercase">Misión especial de enero</p>
          <p className="mt-0.5 text-sm">{text}</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex flex-1 gap-1" role="progressbar" aria-label="Entrenos de la misión" aria-valuenow={Math.min(n, MISSION.target)} aria-valuemin={0} aria-valuemax={MISSION.target}>
              {Array.from({ length: MISSION.target }, (_, i) => (
                <span key={i} className={`h-2 flex-1 rounded-full ${i < n ? "bg-[rgb(246_196_70)]" : "bg-white/10"}`} />
              ))}
            </div>
            <span className="text-xs font-semibold tabular-nums">
              {Math.min(n, MISSION.target)}/{MISSION.target}
            </span>
          </div>
        </div>
        {done && (!claim || claim.status === "rejected") && (
          <Button variant="primary" onClick={() => setOpen(true)}>
            Pedir mi semana
          </Button>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <SendDialog
            onSent={() => {
              setClaim({ status: "pending", note: null });
              setOpen(false);
            }}
          />
        )}
      </Dialog>
    </GlassPanel>
  );
}

function SendDialog({ onSent }: { onSent: () => void }) {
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
      await sendClaim(files.map((f) => f.file));
      toast.success("Capturas enviadas", { description: "Te avisaremos aquí cuando el equipo las revise." });
      onSent();
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <DialogContent title="Pide tu semana de Iglu Member" description="Envía capturas donde se vean tus 10 entrenos de enero.">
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
        {files.length < MISSION.maxFiles && (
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
        data-testid="mission-files"
        onChange={(e) => {
          const picked = [...(e.target.files ?? [])].map((file) => ({ file, url: URL.createObjectURL(file) }));
          setFiles((x) => [...x, ...picked.slice(0, MISSION.maxFiles - x.length)]);
          e.target.value = "";
        }}
      />
      <p className="mt-4 flex gap-2 text-xs text-muted">
        <Lock className="size-4 shrink-0" /> Solo las verá el equipo fundador, junto con cuántos entrenos registraste en enero. Se borran después de revisarlas.
      </p>
      <Button variant="primary" className="mt-4 w-full" disabled={!files.length || busy} onClick={() => void send()}>
        {busy ? "Enviando…" : "Enviar capturas"}
      </Button>
    </DialogContent>
  );
}

/** In the administration panel: the requests that wait for an answer. */
export function MissionReviews({ nameOf, onChange }: { nameOf: (id: string) => string; onChange: () => void }) {
  const [rows, setRows] = useState<(ClaimRow & { pictures: string[] })[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Record<string, string>>({});
  useEffect(() => {
    let gone = false;
    loadClaims()
      .then((all) => Promise.all(all.filter((c) => c.status === "pending").map(async (c) => ({ ...c, pictures: await claimPictures(c.files).catch(() => []) }))))
      .then(
        (r) => !gone && setRows(r),
        () => {},
      );
    return () => {
      gone = true;
    };
  }, []);
  if (!rows.length) return null;
  const decide = async (row: ClaimRow, ok: boolean) => {
    setBusy(true);
    try {
      await decideClaim(row, ok, (note[row.user_id] ?? "").trim());
      toast.success(ok ? `${nameOf(row.user_id)} tiene una semana de Iglu Member` : "Solicitud rechazada");
      setRows((r) => r.filter((x) => x.user_id !== row.user_id));
      if (ok) onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <GlassPanel className="mb-4" data-testid="mission-reviews">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <Trophy className="size-4 text-[rgb(246_196_70)]" /> Misión de enero: {rows.length === 1 ? "1 solicitud" : `${rows.length} solicitudes`}
      </h2>
      <ul className="mt-3 divide-y divide-white/6">
        {rows.map((r) => (
          <li key={r.user_id} className="py-4 last:pb-0">
            <p className="text-sm font-semibold">{nameOf(r.user_id)}</p>
            <p className="mt-0.5 text-xs text-muted">
              {r.workouts} entrenos en {r.days} {r.days === 1 ? "día" : "días"} de enero. {r.on_time} se registraron el mismo día o el siguiente.{r.member ? " Ya es Iglu Member." : ""}
            </p>
            {r.days < MISSION.target && <p className="mt-1 text-xs text-orange">Revisa bien: hay varios entrenos con la misma fecha.</p>}
            <div className="scrollbar-thin mt-3 flex gap-2 overflow-x-auto pb-1">
              {r.pictures.map((src, i) => (
                <a key={src} href={src} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Captura ${i + 1} de ${nameOf(r.user_id)}`} className="h-40 rounded-xl border border-white/10 object-cover" />
                </a>
              ))}
              {!r.pictures.length && <p className="text-xs text-muted">No se pudieron abrir las capturas.</p>}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Input value={note[r.user_id] ?? ""} maxLength={300} onChange={(e) => setNote((n) => ({ ...n, [r.user_id]: e.target.value }))} placeholder="Motivo, si la rechazas" aria-label={`Motivo para ${nameOf(r.user_id)}`} className="min-w-44 flex-1" />
              <Button variant="ghost" disabled={busy} onClick={() => void decide(r, false)}>
                Rechazar
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => void decide(r, true)}>
                Dar 1 semana
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </GlassPanel>
  );
}
