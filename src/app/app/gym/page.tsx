import type { Metadata } from "next";
import { GymZone } from "@/components/modules/gym/gym-zone";

export const metadata: Metadata = { title: "Gym Zone" };
export default function Page() {
  return <GymZone />;
}
