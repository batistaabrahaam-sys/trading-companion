"use client";

import { useEffect, useState } from "react";
import { Droplets, LocateFixed, Minus, Plus, Settings2, Thermometer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { GlassPanel, PanelHeader } from "@/components/ui/panel";
import { ProgressRing } from "@/components/ui/progress-ring";
import { useAppStore } from "@/lib/store";
import { askPlace, baseMl, fetchMaxTemp, forgetPlace, HEAT_FROM, heatMl, liters, OWN_MAX, OWN_MIN, savedPlace, WATER_BASE, waterGoal } from "@/lib/gym/water";
import { addDaysKey, formatDayKey, weekdayOfKey, WEEKDAYS_SHORT } from "@/lib/time";
import type { ISODate, WaterLog } from "@/types/domain";
import { cn } from "@/lib/utils";

const CYAN = "rgb(var(--cyan))";
const STEPS = [
  { ml: 250, label: "Vaso", size: "250 ml" },
  { ml: 500, label: "Botella", size: "500 ml" },
  { ml: 1000, label: "Litro", size: "1 L" },
];

/** Water drunk today against a daily goal that goes up on hot days. */
export function WaterCard({ today }: { today: ISODate }) {
  const water = useAppStore((s) => s.settings.water);
  const patch = useAppStore((s) => s.patchWater);
  const [open, setOpen] = useState(false);

  const day = water.days[today];
  const ml = day?.ml ?? 0;
  const temp = day?.temp ?? null;
  const goal = waterGoal(water, temp);
  const extra = heatMl(temp);
  const left = Math.max(0, goal - ml);
  const week = Array.from({ length: 7 }, (_, i) => addDaysKey(today, i - 6));

  // once a day, on a device that already shared its location; a failure is silent (the card says there is no temperature)
  useEffect(() => {
    const place = temp == null ? savedPlace() : null;
    if (!place) return;
    const ctl = new AbortController();
    fetchMaxTemp(place, ctl.signal)
      .then((t) => patch(today, { temp: t }))
      .catch(() => {});
    return () => ctl.abort();
  }, [temp, today, patch]);

  const note = (className: string) => (
    <button type="button" onClick={() => setOpen(true)} className={cn("w-full min-w-0 items-start gap-2 text-left text-xs text-muted hover:text-fg", className)}>
      <Thermometer className="mt-px size-3.5 shrink-0" />
      <span>
        {temp == null
          ? "Sin temperatura de hoy. Añádela para ajustar tu meta."
          : extra > 0
            ? `Máxima de ${temp} °C: +${liters(extra)} L sobre tu base de ${liters(baseMl(water))} L.`
            : `Máxima de ${temp} °C: hoy no hace falta agua extra.`}
      </span>
    </button>
  );

  return (
    <GlassPanel>
      <PanelHeader
        title="Agua de hoy"
        icon={<Droplets />}
        subtitle={left === 0 ? "Meta del día cumplida" : `Te faltan ${liters(left)} L`}
        action={
          <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
            <Settings2 /> Meta
          </Button>
        }
      />
      <div className="grid gap-5 md:grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,0.9fr)] lg:items-center">
        <div className="flex items-center gap-4 md:block">
          <ProgressRing value={ml / goal} size={128} stroke={10} color={CYAN}>
            <div className="text-center">
              <p className="font-display text-2xl leading-none font-semibold tabular-nums" data-testid="water-ml">
                {liters(ml)} L
              </p>
              <p className="mt-1 text-xs text-muted" data-testid="water-goal">
                de {liters(goal)} L
              </p>
            </div>
          </ProgressRing>
          {note("flex flex-1 md:hidden")}
        </div>

        <div className="min-w-0 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {STEPS.map((s) => (
              <button
                key={s.ml}
                type="button"
                aria-label={`Añadir ${s.size}`}
                onClick={() => patch(today, { addMl: s.ml })}
                className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] px-2 py-2 text-sm font-medium transition-colors hover:border-[rgb(var(--cyan)/0.5)] active:bg-[rgb(var(--cyan)/0.15)]"
              >
                <span className="flex items-center gap-1">
                  <Plus className="size-3.5" /> {s.label}
                </span>
                <span className="text-[11px] text-muted">{s.size}</span>
              </button>
            ))}
          </div>
          <Button size="sm" variant="ghost" disabled={ml === 0} onClick={() => patch(today, { addMl: -250 })}>
            <Minus /> Quitar 250 ml
          </Button>
          {note("hidden md:flex")}
        </div>

        <div className="md:col-span-2 lg:col-span-1">
          <p className="mb-2 text-xs text-muted">Últimos 7 días</p>
          <div className="grid h-24 grid-cols-7 gap-1.5">
            {week.map((d) => {
              const x = water.days[d];
              const ratio = x ? Math.min(1, x.ml / (d === today ? goal : x.goal)) : 0;
              return (
                <div key={d} className="flex min-w-0 flex-col items-center gap-1" title={`${formatDayKey(d, { weekday: "long", day: "numeric" })}: ${liters(x?.ml ?? 0)} L`}>
                  <span className="sr-only">
                    {formatDayKey(d, { weekday: "long", day: "numeric" })}: {liters(x?.ml ?? 0)} litros
                  </span>
                  <span className="relative w-full max-w-7 flex-1 overflow-hidden rounded-md bg-white/[0.05]" aria-hidden>
                    <span className="absolute inset-x-0 bottom-0 rounded-md" style={{ height: `${ratio * 100}%`, background: ratio >= 1 ? CYAN : "rgb(var(--cyan) / 0.45)" }} />
                  </span>
                  <span className={cn("text-[10px]", d === today ? "text-fg" : "text-muted")} aria-hidden>
                    {WEEKDAYS_SHORT[weekdayOfKey(d)]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <DialogContent title="Meta de agua" description="Tu base diaria más un extra si hace calor.">
            <WaterForm today={today} water={water} temp={temp} onDone={() => setOpen(false)} />
          </DialogContent>
        )}
      </Dialog>
    </GlassPanel>
  );
}

function WaterForm({ today, water, temp, onDone }: { today: ISODate; water: WaterLog; temp: number | null; onDone: () => void }) {
  const patch = useAppStore((s) => s.patchWater);
  const [base, setBase] = useState(water.base);
  const [own, setOwn] = useState(String(water.ownMl / 1000));
  const [degrees, setDegrees] = useState(temp == null ? "" : String(temp));
  const [busy, setBusy] = useState(false);
  const [located, setLocated] = useState(() => savedPlace() != null);

  const ownMl = Math.round(Number(own.replace(",", ".")) * 1000);
  const t = degrees.trim() === "" ? null : Math.round(Number(degrees.replace(",", ".")));
  const ownOk = base !== "own" || (ownMl >= OWN_MIN && ownMl <= OWN_MAX);
  const tempOk = t == null || (t >= -50 && t <= 60);
  const valid = ownOk && tempOk;
  const preview = valid ? waterGoal({ ...water, base, ownMl: base === "own" ? ownMl : water.ownMl }, t) : null;

  async function locate() {
    setBusy(true);
    try {
      const place = await askPlace();
      setLocated(true);
      setDegrees(String(await fetchMaxTemp(place)));
    } catch (e) {
      toast.error(e instanceof Error && e.name === "Error" ? e.message : "No se pudo leer la temperatura. Escríbela a mano.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4 p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        patch(today, { base, temp: t, ...(base === "own" ? { ownMl } : {}) });
        toast.success("Meta de agua guardada");
        onDone();
      }}
    >
      <Field label="Base diaria">
        <Select value={base} onChange={(e) => setBase(e.target.value as WaterLog["base"])} data-testid="water-base">
          <option value="man">Hombre adulto · {liters(WATER_BASE.man)} L</option>
          <option value="woman">Mujer adulta · {liters(WATER_BASE.woman)} L</option>
          <option value="own">Mi propia meta</option>
        </Select>
      </Field>
      {base === "own" && (
        <Field label="Litros al día" hint={`De ${OWN_MIN / 1000} a ${OWN_MAX / 1000}`}>
          <Input inputMode="decimal" value={own} onChange={(e) => setOwn(e.target.value)} required />
        </Field>
      )}
      <Field label="Temperatura máxima de hoy (°C)" hint={`Suma 100 ml por cada grado por encima de ${HEAT_FROM} °C, hasta 1,5 L.`}>
        <Input type="number" inputMode="numeric" min={-50} max={60} value={degrees} onChange={(e) => setDegrees(e.target.value)} placeholder="Ej.: 32" />
      </Field>
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={locate}>
            <LocateFixed /> {busy ? "Buscando…" : "Usar mi ubicación"}
          </Button>
          {located && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                forgetPlace();
                setLocated(false);
              }}
            >
              Dejar de usarla
            </Button>
          )}
        </div>
        <p className="text-[11px] text-muted">
          {located ? "La temperatura se actualiza sola cada día en este dispositivo. " : ""}
          Tu ubicación aproximada se guarda solo en este dispositivo y se envía a Open-Meteo para leer el clima.
        </p>
      </div>
      <p className="text-[11px] leading-relaxed text-muted">
        La base es la referencia europea (EFSA) para adultos sanos e incluye el agua de otras bebidas y alimentos. El extra por calor es una estimación. Reparte el agua durante el día; si tienes un problema de riñón o corazón, o estás embarazada, sigue lo que te diga tu médico.
      </p>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm" aria-live="polite">
          Meta de hoy: <strong className="tabular-nums">{preview == null ? "—" : `${liters(preview)} L`}</strong>
        </p>
        <Button type="submit" variant="primary" disabled={!valid || busy}>
          Guardar
        </Button>
      </div>
    </form>
  );
}
