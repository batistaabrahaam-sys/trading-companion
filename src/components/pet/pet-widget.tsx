"use client";

import Link from "next/link";
import { Bird } from "lucide-react";
import { MOOD_TEXT, petName, usePet } from "@/lib/pet/use-pet";
import { Button } from "@/components/ui/button";
import { WidgetFrame } from "@/components/dashboard/widget-frame";
import { PetBar, PetStage } from "./pet-view";

/** Home card: how the penguin is right now. */
export function PetWidget() {
  const { pet, state } = usePet();
  if (!state)
    return (
      <WidgetFrame title="Mi pingüino" icon={<Bird />} href="/app/pet">
        <PetStage look={{ mood: "happy", level: "chick", orange: false }} label="Cría de pingüino" className="-mx-5 -mt-3 min-h-40 flex-1" />
        <div className="pt-2 text-center">
          <p className="text-sm text-muted">Adóptalo: crece con lo que haces cada día.</p>
          <Button asChild size="sm" variant="primary" className="mt-3">
            <Link href="/app/pet">Adoptar</Link>
          </Button>
        </div>
      </WidgetFrame>
    );
  const { today } = state;
  return (
    <WidgetFrame title={petName(pet.name)} icon={<Bird />} href="/app/pet" subtitle={state.mood === "sick" ? "Está enfermo. Aliméntalo para curarlo" : MOOD_TEXT[state.mood]}>
      <PetStage look={{ mood: state.mood, level: state.level, orange: pet.orange }} fed={today.eaten} label={`${petName(pet.name)}: ${MOOD_TEXT[state.mood]}`} className="-mx-5 -mt-2 min-h-44 flex-1" />
      <div className="grid grid-cols-2 gap-4 pt-3">
        <PetBar label="Energía" value={state.energy} />
        <PetBar label="Músculo" value={state.muscle} tone="bg-emerald" />
      </div>
    </WidgetFrame>
  );
}
