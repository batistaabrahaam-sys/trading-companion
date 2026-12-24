import type { Metadata } from "next";
import { PetPage } from "@/components/modules/pet/pet-page";

export const metadata: Metadata = { title: "Mi pingüino" };
export default function Page() {
  return <PetPage />;
}
