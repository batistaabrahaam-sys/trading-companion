import type { Metadata } from "next";
import { CompanionView } from "@/components/modules/companion/companion-view";

export const metadata: Metadata = { title: "AI Companion" };
export default function Page() {
  return <CompanionView />;
}
