import type { Metadata } from "next";
import { NearbyView } from "@/components/modules/nearby/nearby-view";

export const metadata: Metadata = { title: "Personas cerca" };
export default function Page() {
  return <NearbyView />;
}
