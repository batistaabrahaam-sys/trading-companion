import type { Metadata } from "next";
import { RoutinesView } from "@/components/modules/routines/routines-view";

export const metadata: Metadata = { title: "Rutinas" };
export default function Page() {
  return <RoutinesView />;
}
