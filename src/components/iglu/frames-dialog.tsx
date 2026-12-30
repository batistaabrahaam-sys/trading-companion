"use client";

import { useEffect, useRef, useState } from "react";
import { Lock, Search, Sparkles, UserRound } from "lucide-react";
import { toast } from "sonner";
import { create } from "zustand";
import { ACTIVE_GOAL, FRAMES, PROGRESS_GOAL, countries, frameOf, type FrameDef, type FrameGroup } from "@/lib/iglu/frames";
import { openIglu, useFrame, useIgluPreview, useIgluView } from "@/lib/iglu/membership";
import { useMonthlyProgress } from "@/lib/progress/use-monthly";
import { checkIn, chooseFrame, drawFrame, refreshRoles, unlockProgressFrames, useMyAccount, useUnlocks } from "@/lib/roles";
import { useAppStore } from "@/lib/store";
import { useToday } from "@/lib/store/hooks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { FrameArt } from "./frame";

const useOpen = create<{ open: boolean }>(() => ({ open: false }));
/** different days in the app, up to five; null: not known */
const useDays = create<{ days: number | null }>(() => ({ days: null }));
export const openFrames = () => useOpen.setState({ open: true });

const TITLES: Record<FrameGroup, string> = { member: "Iglu Member", progress: "En movimiento, por tu progreso", active: "Por entrar 5 días", special: "Especiales al azar" };
const say = (e: unknown) => toast.error((e as Error).message);
/** the server gives one each month of UTC */
const thisMonth = () => new Date().toISOString().slice(0, 7);

/** Opens the frames of the month as soon as the progress gets there, and the ones of five days, wherever the person is. */
export function FrameUnlocker() {
  const unlocks = useUnlocks();
  if (!unlocks) return null;
  return (
    <>
      {!unlocks.some((u) => u.kind === "progress") && <Watch />}
      {!unlocks.some((u) => u.kind === "active") && <CheckIn />}
    </>
  );
}
function CheckIn() {
  const today = useToday();
  useEffect(() => {
    if (!today) return;
    checkIn().then(
      async (days) => {
        useDays.setState({ days });
        if (days < ACTIVE_GOAL) return;
        await refreshRoles();
        toast.success("Ganaste 3 marcos nuevos", { description: "Por entrar 5 días a Penguin.", action: { label: "Verlos", onClick: openFrames } });
      },
      () => {},
    );
  }, [today]);
  return null;
}
function Watch() {
  const score = useMonthlyProgress()?.[0]?.score ?? 0;
  const asked = useRef(false);
  useEffect(() => {
    if (score < PROGRESS_GOAL || asked.current) return;
    asked.current = true;
    unlockProgressFrames().then(
      () => toast.success("Ganaste 5 marcos en movimiento", { description: "Llegaste al 20 % de tu mes.", action: { label: "Verlos", onClick: openFrames } }),
      () => {},
    );
  }, [score]);
  return null;
}

export function FramesDialog() {
  const open = useOpen((s) => s.open);
  const account = useMyAccount();
  return (
    <Dialog open={open && !!account} onOpenChange={(o) => useOpen.setState({ open: o })}>
      {open && account && (
        <DialogContent className="z-[75] sm:max-w-2xl" title="Marcos de perfil" description="Los ves tú y las personas que entran en tu perfil.">
          <Picker />
        </DialogContent>
      )}
    </Dialog>
  );
}

function Picker() {
  const worn = useFrame(true, null);
  const member = useIgluView() === "member";
  const preview = useIgluPreview((s) => s.view) === "member";
  const unlocks = useUnlocks();
  const score = useMonthlyProgress()?.[0]?.score ?? 0;
  const initial = useAppStore((s) => s.settings.displayName).trim()[0]?.toUpperCase();
  const [look, setLook] = useState<{ frame: string; flag: string | null } | null>(null);
  const [helmetOpen, setHelmetOpen] = useState(false);
  const [flags, setFlags] = useState(false);
  const [busy, setBusy] = useState(false);

  const shown = look ?? worn ?? { frame: "none", flag: null };
  const def = frameOf(shown.frame);
  const has = (f: FrameDef) => (preview ? true : f.group === "member" ? member : !!unlocks?.some((u) => u.frame === f.id) && (f.group === "progress" || f.group === "active" || member));
  const mine = !def || has(def);
  const same = (worn?.frame ?? "none") === shown.frame && (shown.frame !== "flag" || worn?.flag === shown.flag);
  const days = useDays((s) => s.days);
  const visits = `Entra ${ACTIVE_GOAL} días a Penguin para ganarlos.${days ? ` Llevas ${days}.` : ""}`;
  const drawn = !!unlocks?.some((u) => u.kind === "special" && u.month === thisMonth());
  const allSpecials = FRAMES.filter((f) => f.group === "special").every((f) => unlocks?.some((u) => u.frame === f.id));

  const see = (frame: string, flag: string | null = null) => {
    setLook({ frame, flag });
    setHelmetOpen(false);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      say(e);
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      if (preview) useIgluPreview.setState({ frame: shown.frame, flag: shown.flag });
      else await chooseFrame(shown.frame, shown.frame === "flag" ? shown.flag : null);
      setLook(null);
      toast.success(shown.frame === "none" ? "Tu perfil queda sin marco" : "Marco cambiado");
    });
  const draw = () =>
    run(async () => {
      const got = await drawFrame();
      if (!got) return void toast("Ya tienes todos los marcos especiales");
      see(got);
      toast.success(`Te tocó: ${frameOf(got)?.label}`);
    });

  const face = (size: number) => (
    <span aria-hidden className="grid place-items-center rounded-full bg-gradient-to-br from-accent to-[rgb(120_84_190)] font-display font-semibold text-snow" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {initial || <UserRound style={{ width: size * 0.45, height: size * 0.45 }} />}
    </span>
  );
  const why = def && !mine ? (def.group === "member" ? "Es para Iglu Member." : def.group === "progress" ? `Se gana al llegar al 20 % de tu mes. Vas en ${Math.round(score * 100)} %.` : def.group === "active" ? visits : member ? "Te puede tocar en el marco de cada mes." : "Le toca al azar a los Iglu Member.") : null;

  return (
    <div className="space-y-6">
      <div className="sticky -top-4 z-10 -mx-5 -mt-4 flex items-center gap-4 border-b border-white/8 bg-bg-2 px-5 py-3 sm:gap-8 sm:px-8">
        <button type="button" disabled={!def?.opens} onClick={() => setHelmetOpen((v) => !v)} aria-label={def?.opens ? (helmetOpen ? "Cerrar el casco" : "Abrir el casco") : "Vista del marco"} className="grid size-36 shrink-0 place-items-center sm:size-44" data-testid="frame-preview">
          <FrameArt frame={shown.frame} flag={shown.flag} size={92} width={6} open={helmetOpen}>
            {face(92)}
          </FrameArt>
        </button>
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-semibold tracking-tight">{def?.label ?? "Sin marco"}</p>
          <p className="mt-1 text-xs text-muted">{why ?? (def?.opens ? "Toca el casco para abrirlo y ver la foto." : same ? "Es el que llevas ahora." : "Así se verá en tu perfil.")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {mine ? (
              <Button size="sm" variant="primary" disabled={busy || same || (shown.frame === "flag" && !shown.flag)} onClick={() => void save()}>
                {same ? "En uso" : "Usar este marco"}
              </Button>
            ) : (
              def?.group !== "progress" &&
              def?.group !== "active" &&
              !member && (
                <Button size="sm" variant="primary" onClick={() => openIglu()}>
                  Ver Iglu Member
                </Button>
              )
            )}
            {shown.frame === "flag" && (
              <Button size="sm" variant="glass" onClick={() => setFlags(true)}>
                {shown.flag ? "Cambiar país" : "Elegir país"}
              </Button>
            )}
            {def && (
              <Button size="sm" variant="ghost" onClick={() => see("none")}>
                Sin marco
              </Button>
            )}
          </div>
        </div>
      </div>

      {flags && <Countries value={shown.flag} onPick={(c) => (see("flag", c), setFlags(false))} />}

      {(["member", "active", "progress", "special"] as const).map((g) => (
        <section key={g} aria-label={TITLES[g]}>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold">{TITLES[g]}</h3>
              <p className="text-xs text-muted">
                {g === "member"
                  ? "Disponibles siempre con tu membresía."
                  : g === "active"
                    ? unlocks?.some((u) => u.kind === "active")
                      ? "Ya son tuyos. Elige el que quieras."
                      : visits
                  : g === "progress"
                    ? unlocks?.some((u) => u.kind === "progress")
                      ? "Ya son tuyos."
                      : `Llega al 20 % de tu mes para ganarlos. Vas en ${Math.round(score * 100)} %.`
                    : "Solo Iglu Member. Cada mes te toca uno distinto."}
              </p>
            </div>
            {g === "special" && member && !preview && !allSpecials && (
              <Button size="sm" variant={drawn ? "glass" : "primary"} disabled={busy || drawn || !unlocks} onClick={() => void draw()}>
                <Sparkles /> {drawn ? "Vuelve el mes que viene" : "Abrir el de este mes"}
              </Button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {FRAMES.filter((f) => f.group === g).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={shown.frame === f.id}
                onClick={() => {
                  see(f.id, f.id === "flag" ? (worn?.flag ?? null) : null);
                  if (f.id === "flag" && !worn?.flag) setFlags(true);
                }}
                className={cn("relative flex flex-col items-center gap-1.5 rounded-2xl border px-1.5 pt-3 pb-2.5 text-center transition", shown.frame === f.id ? "border-accent/60 bg-accent/12" : "border-white/8 bg-white/[0.02] hover:bg-white/[0.05]")}
              >
                <span className="grid h-20 place-items-center">
                  <FrameArt frame={f.id} flag={worn?.flag} size={46} width={3} still>
                    {face(46)}
                  </FrameArt>
                </span>
                <span className="text-[11.5px] leading-tight">{f.label}</span>
                {!has(f) && (
                  <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-black/55 text-white">
                    <Lock className="size-3" aria-label="Bloqueado" />
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function Countries({ value, onPick }: { value: string | null; onPick: (code: string) => void }) {
  const [all] = useState(countries);
  const [q, setQ] = useState("");
  const list = all.filter((c) => plain(c.name).includes(plain(q.trim())));
  return (
    <div className="glass-inset rounded-2xl p-3.5" data-testid="countries">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar país…" aria-label="Buscar país" className="pl-9" />
      </div>
      <ul className="scrollbar-thin mt-3 grid max-h-56 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-3">
        {list.map((c) => (
          <li key={c.code}>
            <button type="button" aria-pressed={value === c.code} onClick={() => onPick(c.code)} className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[12.5px] hover:bg-white/[0.06]", value === c.code && "bg-accent/15")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/flags/${c.code}.webp`} alt="" loading="lazy" width={24} height={18} className="h-[18px] w-6 shrink-0 rounded-[2px] object-cover" />
              <span className="truncate">{c.name}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="col-span-full py-4 text-center text-xs text-muted">Ningún país con ese nombre</li>}
      </ul>
    </div>
  );
}
