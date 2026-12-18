import type { MuscleGroup } from "@/types/domain";

export const MUSCLES: { id: MuscleGroup; label: string }[] = [
  { id: "chest", label: "Pecho" },
  { id: "back", label: "Espalda" },
  { id: "shoulders", label: "Hombros" },
  { id: "biceps", label: "Bíceps" },
  { id: "triceps", label: "Tríceps" },
  { id: "legs", label: "Piernas" },
  { id: "abs", label: "Abdomen" },
];
export const MUSCLE_LABEL: Record<MuscleGroup, string> = Object.fromEntries(MUSCLES.map((m) => [m.id, m.label])) as Record<MuscleGroup, string>;

export interface CatalogExercise {
  name: string;
  muscle: MuscleGroup;
  calisthenics: boolean;
}

const gym = (muscle: MuscleGroup, names: string[]): CatalogExercise[] => names.map((name) => ({ name, muscle, calisthenics: false }));
const cal = (muscle: MuscleGroup, names: string[]): CatalogExercise[] => names.map((name) => ({ name, muscle, calisthenics: true }));

/** Suggested exercises. The user can always type any other name. */
export const CATALOG: CatalogExercise[] = [
  ...gym("chest", ["Press de banca", "Press inclinado con mancuernas", "Aperturas con mancuernas", "Cruce de poleas", "Press en máquina"]),
  ...cal("chest", ["Flexiones", "Flexiones diamante", "Flexiones declinadas", "Fondos en paralelas"]),
  ...gym("back", ["Jalón al pecho", "Remo con barra", "Remo con mancuerna", "Remo en polea baja", "Peso muerto rumano", "Pullover en polea"]),
  ...cal("back", ["Dominadas", "Dominadas supinas (chin-ups)", "Remo australiano", "Superman"]),
  ...gym("shoulders", ["Press militar", "Press Arnold", "Elevaciones laterales", "Pájaros (deltoide posterior)", "Face pull"]),
  ...cal("shoulders", ["Flexiones pike", "Pino asistido en pared"]),
  ...gym("biceps", ["Curl con barra", "Curl con mancuernas", "Curl martillo", "Curl en banco Scott", "Curl en polea"]),
  ...cal("biceps", ["Dominadas supinas lentas"]),
  ...gym("triceps", ["Extensión en polea", "Press francés", "Extensión por encima de la cabeza", "Patada de tríceps", "Press cerrado"]),
  ...cal("triceps", ["Fondos en banco", "Flexiones cerradas"]),
  ...gym("legs", ["Sentadilla", "Prensa de piernas", "Zancadas", "Extensión de cuádriceps", "Curl femoral", "Hip thrust", "Elevación de gemelos"]),
  ...cal("legs", ["Sentadilla con peso corporal", "Sentadilla búlgara", "Sentadilla pistol asistida", "Puente de glúteo", "Saltos al cajón"]),
  ...gym("abs", ["Crunch en polea", "Rueda abdominal", "Press Pallof"]),
  ...cal("abs", ["Plancha", "Plancha lateral", "Elevaciones de piernas colgado", "L-sit", "Hollow hold", "Crunch"]),
];

/** Group of an exercise by name (catalog first, then the user's own history). */
export function catalogFind(name: string): CatalogExercise | undefined {
  const n = name.trim().toLowerCase();
  return CATALOG.find((e) => e.name.toLowerCase() === n);
}

export const TECHNIQUE_LABEL: Record<number, string> = {
  1: "Sin control",
  2: "Irregular",
  3: "Correcta",
  4: "Muy controlada",
  5: "Perfecta",
};
