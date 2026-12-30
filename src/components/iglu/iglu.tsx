"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, Lock, X } from "lucide-react";
import { toast } from "sonner";
import { LIMITS, PRICE, SECTIONS, lockedSection, openIglu, useCanPreview, useIgluDialog, useIgluPreview, useIgluView, useIgluVisible, useMyCard, useTrialDays, type CardStyle, type Frame, type IgluView, type Limited } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { setFrame, useMemberOf } from "@/lib/roles";
import { dayKey, formatDayKey } from "@/lib/time";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { GlassPanel } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { IgluCard } from "./iglu-card";

const VIEWS: { value: IgluView; label: string }[] = [
  { value: "off", label: "Normal" },
  { value: "free", label: "Gratis" },
  { value: "ended", label: "Tras 1 mes" },
  { value: "member", label: "Miembro" },
];
const FRAMES: { id: Frame; label: string }[] = [
  { id: "none", label: "Sin marco" },
  { id: "chrome", label: "Cromo" },
  { id: "ice", label: "Hielo" },
  { id: "aurora", label: "Aurora" },
  { id: "gold", label: "Oro" },
];
const FRAME_CSS: Record<Exclude<Frame, "none">, string> = {
  chrome: "conic-gradient(from 210deg,#fff,#6f7887,#f4f6fa,#8d96a5,#fff,#59616f,#e8ecf2,#fff)",
  ice: "conic-gradient(from 120deg,#e8f7ff,#4fb2ea,#c9f0ff,#1f77c9,#e8f7ff,#79cdf5,#e8f7ff)",
  aurora: "conic-gradient(from 40deg,#5ef2c2,#4f8dfd,#a56bff,#ff7ac0,#5ef2c2)",
  gold: "conic-gradient(from 210deg,#fff3c4,#b9801f,#ffe08a,#8a5a12,#fff3c4,#d6a23a,#fff3c4)",
};

/** Puts the member's frame around a picture: the signed-in person's, or the one of `id`. Without one, it stays as it is. */
export function MemberFrame({ own, id = null, width = 4, className, children }: { own: boolean; id?: string | null; width?: number; className?: string; children: React.ReactNode }) {
  const mine = useMyCard();
  const theirs = useMemberOf(own ? null : id);
  const frame = (own ? mine : theirs)?.frame ?? "none";
  if (frame === "none") return children;
  return (
    <span data-testid="member-frame" className={cn("inline-grid shrink-0 rounded-full shadow-[0_4px_14px_-4px_rgb(0_0_0/0.6)]", className)} style={{ padding: width, background: FRAME_CSS[frame] }}>
      {children}
    </span>
  );
}

/** Small button next to the profile one. */
export function IgluButton({ className }: { className?: string }) {
  if (!useIgluVisible()) return null;
  return (
    <button
      type="button"
      onClick={() => openIglu()}
      aria-label="Iglu Member"
      title="Iglu Member"
      className={cn("grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-white/40 bg-[linear-gradient(135deg,#ffffff,#a9b1bf_45%,#f3f5f8_60%,#7d8696)] shadow-[0_3px_12px_-3px_rgb(0_0_0/0.5)] transition hover:brightness-110", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/iglu/head.webp" alt="" draggable={false} className="w-[78%]" />
    </button>
  );
}

const sinceText = (iso: string) => `MIEMBRO DESDE ${formatDayKey(dayKey(new Date(iso), "UTC"), { month: "2-digit", year: "2-digit" })}`;

export function IgluDialog() {
  const { open, why } = useIgluDialog();
  const visible = useIgluVisible();
  const canPreview = useCanPreview();
  const view = useIgluView();
  const preview = useIgluPreview();
  const mine = useMyCard();
  const days = useTrialDays();
  const name = useAppStore((s) => s.settings.displayName).trim() || "Penguin";
  const member = view === "member";
  const pick = (frame: Frame) => {
    if (preview.view === "member") return useIgluPreview.setState({ frame });
    setFrame(frame).then(
      () => toast.success("Marco cambiado"),
      () => toast.error("No se pudo cambiar el marco"),
    );
  };
  const rows: { label: string; free: string; paid: string }[] = [
    ...(Object.keys(LIMITS) as Limited[]).map((k) => ({ label: LIMITS[k].label, free: String(LIMITS[k].max), paid: "Sin límite" })),
    ...SECTIONS.map((s) => ({ label: s.label, free: s.trial ? "1 mes" : "", paid: "Sí" })),
    { label: "Marcos de perfil", free: "", paid: "Sí" },
    { label: "Tarjeta 3D en tu perfil", free: "", paid: "Sí" },
  ];
  return (
    <Dialog open={open && visible} onOpenChange={(o) => !o && useIgluDialog.setState({ open: false })}>
      {open && visible && (
        <DialogContent className="z-[70] sm:max-w-xl" title="Iglu Member" description={why ? `${why}. Con Iglu Member no tienes ese límite.` : "Todo Penguin Companion, sin límites."}>
          <div className="space-y-5">
            <IgluCard style={mine?.card ?? preview.card} name={name} since={mine ? sinceText(mine.since) : "IGLU MEMBER"} className="-my-2" />
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="font-display text-2xl font-semibold tracking-tight">{PRICE}</p>
                <p className="text-xs text-muted">{member ? "Gracias por ser parte del iglú." : days !== null ? `Te toca al azar la tarjeta plata o la negra. Te quedan ${days} ${days === 1 ? "día" : "días"} gratis de Station.` : "Te toca al azar la tarjeta plata o la negra."}</p>
              </div>
              <Button variant="primary" disabled>
                {member ? "Ya eres miembro" : "Disponible pronto"}
              </Button>
            </div>
            {!member && <p className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-xs text-muted">El pago abrirá pronto. Todo lo que ya creaste sigue siendo tuyo: los límites solo cuentan para lo nuevo.</p>}
            {member && (
              <div>
                <p className="mb-2 text-xs font-medium text-muted">Marco de tu perfil</p>
                <div role="group" aria-label="Marco de perfil" className="flex flex-wrap gap-2">
                  {FRAMES.map((f) => (
                    <button key={f.id} type="button" aria-pressed={mine?.frame === f.id} onClick={() => pick(f.id)} className={cn("flex h-9 items-center gap-2 rounded-xl border px-2.5 text-xs", mine?.frame === f.id ? "border-accent/50 bg-accent/15 text-fg" : "border-white/10 text-muted")}>
                      <span className="size-4 rounded-full border border-white/20" style={{ background: f.id === "none" ? undefined : FRAME_CSS[f.id] }} />
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {canPreview && (
              <div className="glass-inset space-y-3 rounded-2xl p-4" data-testid="iglu-preview">
                <div>
                  <p className="text-[13px] font-semibold">Vista previa del equipo fundador</p>
                  <p className="text-xs text-muted">Mira la app como la ve otra persona, solo en este dispositivo.</p>
                </div>
                <div className="overflow-x-auto">
                  <Segmented<IgluView> size="sm" className="[&_span]:whitespace-nowrap" value={preview.view} onChange={(v) => useIgluPreview.setState({ view: v })} options={VIEWS} />
                </div>
                {preview.view === "member" && (
                  <Segmented<CardStyle>
                    size="sm"
                    value={preview.card}
                    onChange={(v) => useIgluPreview.setState({ card: v })}
                    options={[
                      { value: "silver", label: "Plata" },
                      { value: "black", label: "Negra" },
                    ]}
                  />
                )}
              </div>
            )}
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-xs text-muted">
                  <th className="pb-2 text-left font-medium">Qué incluye</th>
                  <th className="w-20 pb-2 font-medium">Gratis</th>
                  <th className="w-24 pb-2 font-medium text-fg">Iglu Member</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className="border-t border-white/6">
                    <td className="py-2 pr-2">{r.label}</td>
                    <td className="py-2 text-center text-muted">{r.free || <X className="mx-auto size-4 opacity-60" aria-label="No" />}</td>
                    <td className="py-2 text-center font-medium">{r.paid === "Sí" ? <Check className="mx-auto size-4 text-emerald" aria-label="Sí" /> : r.paid}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

/** In place of a section that is only for members. */
export function IgluGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const view = useIgluView();
  const card = useIgluPreview((s) => s.card);
  const locked = lockedSection(pathname, view);
  if (!locked) return children;
  return (
    <GlassPanel className="mx-auto mt-6 max-w-md p-8 text-center" data-testid="iglu-gate">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/iglu/${card}.webp`} alt="" className="mx-auto -mt-2 w-64" />
      <h1 className="mt-3 flex items-center justify-center gap-2 font-display text-xl font-semibold tracking-tight">
        <Lock className="size-4 text-muted" /> {locked.label} es para miembros
      </h1>
      <p className="mt-2 text-sm text-muted">{locked.trial ? "Tu primer mes gratis terminó. Lo que creaste sigue guardado." : "Tus datos siguen guardados y vuelven cuando seas Iglu Member."}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button variant="primary" onClick={() => openIglu()}>
          Ver Iglu Member
        </Button>
        <Button asChild>
          <Link href="/app">Ir a Inicio</Link>
        </Button>
      </div>
    </GlassPanel>
  );
}

/** The card on a member's profile. */
export function ProfileIgluCard({ own, id, name }: { own: boolean; id: string; name: string }) {
  const mine = useMyCard();
  const theirs = useMemberOf(own ? null : id);
  const m = own ? mine : theirs;
  if (!m) return null;
  return (
    <div className="mt-4 max-w-md">
      <IgluCard style={m.card} name={name} since={sinceText(m.since)} />
      <p className="text-center text-[11px] text-muted">Gírala con el dedo</p>
    </div>
  );
}

/** How much of the free month of Station is left. */
export function TrialNote() {
  const days = useTrialDays();
  if (days === null) return null;
  return (
    <p className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-xs text-muted">
      <span>
        Station es gratis durante tu primer mes. {days === 1 ? "Te queda 1 día." : `Te quedan ${days} días.`}
      </span>
      <button type="button" onClick={() => openIglu()} className="font-medium text-accent hover:underline">
        Ver Iglu Member
      </button>
    </p>
  );
}
