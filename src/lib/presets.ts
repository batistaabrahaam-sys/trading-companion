import type { AccentName } from "@/types/domain";

/** Templates the user can add explicitly — never inserted automatically. */
export const SESSION_PRESETS: { name: string; timezone: string; start: string; end: string; days: number[]; color: AccentName }[] = [
  { name: "Sídney", timezone: "Australia/Sydney", start: "08:00", end: "17:00", days: [1, 2, 3, 4, 5], color: "violet" },
  { name: "Tokio", timezone: "Asia/Tokyo", start: "09:00", end: "18:00", days: [1, 2, 3, 4, 5], color: "orange" },
  { name: "Londres", timezone: "Europe/London", start: "08:00", end: "16:30", days: [1, 2, 3, 4, 5], color: "cyan" },
  { name: "Nueva York", timezone: "America/New_York", start: "09:30", end: "16:00", days: [1, 2, 3, 4, 5], color: "emerald" },
  // The busiest hours of gold futures (GC, MGC): the classic COMEX floor session. The contract itself trades almost 24 h.
  { name: "Oro", timezone: "America/New_York", start: "08:20", end: "13:30", days: [1, 2, 3, 4, 5], color: "gold" },
];

export const TASK_CATEGORIES = ["Preparación", "Análisis", "Gestión de riesgo", "Revisión", "Estudio", "Personal", "General"];
export const RULE_CATEGORIES = ["Riesgo", "Entrada", "Salida", "Psicología", "Rutina", "General"];
