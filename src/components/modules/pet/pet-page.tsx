"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Check, Dumbbell, Info, LineChart, ListChecks, Pencil, Plus, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { LEVEL_TEXT, MOOD_TEXT, petName, usePet } from "@/lib/pet/use-pet";
import type { Food, FoodId, PetState } from "@/lib/pet/life";
import { formatDayKey } from "@/lib/time";
import type { ISODate } from "@/types/domain";
import { PetBar, PetStage } from "@/components/pet/pet-view";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";

const FOOD: Record<FoodId, { label: string; icon: LucideIcon; href: string }> = {
  tasks: { label: "Tareas", icon: ListChecks, href: "/app/tasks" },
  training: { label: "Entrenamiento", icon: Dumbbell, href: "/app/gym" },
  trading: { label: "Día de trading", icon: LineChart, href: "/app/trading" },
  books: { label: "Lectura", icon: BookOpen, href: "/app/books" },
};

function message(s: PetState, name: string) {
  const left = Math.max(0, s.today.need - s.today.eaten);
  if (s.mood === "sick") return `${name} pasó varios días sin comer y se enfermó. Aliméntalo dos o tres días seguidos y se cura.`;
  if (!left) return `${name} ya comió todo lo de hoy.`;
  if (s.mood === "sad") return `${name} tiene hambre. Le faltan ${left} puntos de comida hoy.`;
  return `Le faltan ${left} puntos de comida para terminar bien el día.`;
}

export function PetPage() {
  const hydrated = useHydrated();
  const { pet, state, today } = usePet();
  if (!hydrated || !today) return <PageSkeleton />;
  return (
    <div>
      <PageHeader
        eyebrow="Mascota"
        title={state ? petName(pet.name) : "Adopta tu pingüino"}
        description={state ? "Come lo que tú haces: tareas, entrenos y lectura. Si lo cuidas, crece y se pone fuerte." : "Come lo que tú haces cada día. Si lo cuidas crece y se pone fuerte; si lo descuidas, se pone triste."}
        actions={<Badge tone="blue">Beta</Badge>}
      />
      {state ? <Home state={state} today={today} /> : <Adopt today={today} />}
    </div>
  );
}

function Adopt({ today }: { today: ISODate }) {
  const setSettings = useAppStore((s) => s.setSettings);
  const pet = useAppStore((s) => s.settings.pet);
  const [name, setName] = useState("");
  return (
    <GlassPanel className="ios-flat mx-auto max-w-xl">
      <PetStage look={{ mood: "happy", level: "chick", orange: pet.orange }} label="Cría de pingüino" className="h-72 sm:h-80" />
      <form
        className="mx-auto mt-4 flex max-w-sm flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setSettings({ pet: { ...pet, name: name.trim(), since: today } });
          toast.success("Ya tienes pingüino");
        }}
      >
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="Ponle un nombre" aria-label="Nombre del pingüino" />
        <Button type="submit" variant="primary">
          Adoptar
        </Button>
      </form>
    </GlassPanel>
  );
}

function Home({ state, today }: { state: PetState; today: ISODate }) {
  const pet = useAppStore((s) => s.settings.pet);
  const setSettings = useAppStore((s) => s.setSettings);
  const [editing, setEditing] = useState(false);
  const name = petName(pet.name);
  const { need, eaten, foods } = state.today;
  return (
    <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
      <GlassPanel className="ios-flat self-start xl:sticky xl:top-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone={state.mood === "sick" ? "danger" : state.mood === "sad" ? "orange" : "emerald"}>{MOOD_TEXT[state.mood]}</Badge>
            <Badge>{LEVEL_TEXT[state.level]}</Badge>
          </div>
          <Button size="sm" variant="ghost" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>
            <Pencil /> Editar
          </Button>
        </div>
        {editing && (
          <div className="mt-3 grid gap-3 rounded-2xl border border-white/8 bg-white/[0.03] p-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs text-muted">
              Nombre
              <Input value={pet.name} onChange={(e) => setSettings({ pet: { ...pet, name: e.target.value } })} maxLength={20} placeholder="Tu pingüino" />
            </label>
            <div className="space-y-1.5 text-xs text-muted">
              <p>Pico y patas</p>
              <Segmented<"grey" | "orange">
                value={pet.orange ? "orange" : "grey"}
                onChange={(v) => setSettings({ pet: { ...pet, orange: v === "orange" } })}
                options={[
                  { value: "grey", label: "Grises" },
                  { value: "orange", label: "Naranjas" },
                ]}
              />
            </div>
          </div>
        )}
        <PetStage look={{ mood: state.mood, level: state.level, orange: pet.orange }} fed={eaten} label={`${name}: ${MOOD_TEXT[state.mood]}`} className="my-2 h-80 sm:h-[26rem]" />
        <p className="text-center text-sm" aria-live="polite">
          {message(state, name)}
        </p>
        <p className="mt-1 text-center text-xs text-muted">Tócalo para saludarlo. Arrastra para girarlo.</p>
      </GlassPanel>

      <div className="space-y-4">
        <GlassPanel>
          {state.mood === "sick" ? (
            <PetBar label="Recuperación" value={Math.round(state.cure * 100)} tone="bg-orange" />
          ) : (
            <div className="space-y-4">
              <PetBar label="Energía" value={state.energy} />
              <PetBar label="Humor" value={state.humor} tone="bg-violet" />
              <PetBar label="Músculo" value={state.muscle} tone="bg-emerald" />
              {state.growth < 1 && <PetBar label="Crecimiento" value={Math.round(state.growth * 100)} tone="bg-cyan" />}
            </div>
          )}
          <p className="mt-4 text-xs text-muted">{state.daysOld ? `Contigo desde hace ${state.daysOld} ${state.daysOld === 1 ? "día" : "días"}` : "Acaba de llegar"}</p>
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Comida de hoy" icon={<UtensilsCrossed />} subtitle={`${eaten} de ${need} puntos`} />
          <div className="mb-3 h-2.5 overflow-hidden rounded-full bg-white/8" aria-hidden>
            <div className={cn("h-full rounded-full transition-[width] duration-700", eaten >= need ? "bg-emerald" : "bg-accent")} style={{ width: `${Math.min(100, (eaten / need) * 100)}%` }} />
          </div>
          <ul>
            {foods.map((f) => (
              <FoodRow key={f.id} food={f} today={today} />
            ))}
          </ul>
        </GlassPanel>

        {state.history.length > 1 && (
          <GlassPanel>
            <p className="mb-3 text-xs text-muted">Energía de los últimos {state.history.length} días</p>
            <div className="flex h-20 items-end gap-1.5">
              {state.history.map((d) => (
                <div key={d.day} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${formatDayKey(d.day, { day: "numeric", month: "long" })}: ${Math.round(d.energy)}%`}>
                  <span className={cn("block w-full rounded-t-[4px]", d.day === today ? "bg-accent" : "bg-accent/45")} style={{ height: `${Math.max(3, d.energy)}%` }} aria-hidden />
                  <span className="sr-only">
                    {formatDayKey(d.day, { day: "numeric", month: "long" })}: {Math.round(d.energy)}%
                  </span>
                </div>
              ))}
            </div>
          </GlassPanel>
        )}

        <GlassPanel>
          <PanelHeader title="Cómo cuidarlo" icon={<Info />} />
          <ul className="list-disc space-y-1.5 pl-4 text-sm text-muted">
            <li>Mientras más tareas tengas en el día, más hambre tiene.</li>
            <li>Solo los entrenamientos le dan músculo, y lo pierde poco a poco si dejas de entrenar.</li>
            <li>Aguanta varios días de descanso si está bien alimentado.</li>
            <li>Si llega a cero de energía y sigue tres días sin comer, se enferma. Siempre se puede curar.</li>
          </ul>
        </GlassPanel>
      </div>
    </div>
  );
}

function FoodRow({ food, today }: { food: Food; today: ISODate }) {
  const { label, icon: Icon, href } = FOOD[food.id];
  const full = food.max > 0 && food.points >= food.max;
  return (
    <li className="border-t border-white/6 py-3 first:border-0 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl border", full ? "border-emerald/40 bg-emerald/15 text-emerald" : "border-white/8 bg-white/[0.04] text-accent")}>
          {full ? <Check className="size-4" /> : <Icon className="size-4" />}
        </span>
        <Link href={href} className="min-w-0 flex-1 hover:text-accent">
          <p className="text-sm font-medium">{label}</p>
          <p className="truncate text-xs text-muted">{food.detail}</p>
        </Link>
        <span className="shrink-0 text-sm tabular-nums">
          {food.points > 0 ? "+" : ""}
          {food.points}
          <span className="text-muted"> / {food.max}</span>
        </span>
      </div>
      {food.id === "books" && <Pages today={today} />}
    </li>
  );
}

/** For paper books, or pages read outside the app. */
function Pages({ today }: { today: ISODate }) {
  const add = useAppStore((s) => s.addPages);
  const [n, setN] = useState("");
  const pages = Math.floor(Number(n));
  const ok = pages >= 1 && pages <= 500;
  return (
    <form
      className="mt-2.5 flex gap-2 pl-12"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        add(today, pages);
        setN("");
        toast.success(`${pages} ${pages === 1 ? "página anotada" : "páginas anotadas"}`);
      }}
    >
      <Input inputMode="numeric" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, "").slice(0, 3))} placeholder="Páginas que leíste" aria-label="Páginas que leíste" className="h-9" />
      <Button type="submit" size="sm" className="h-9" disabled={!ok}>
        <Plus /> Anotar
      </Button>
    </form>
  );
}
