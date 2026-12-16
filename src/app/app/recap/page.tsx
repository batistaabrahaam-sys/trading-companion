import type { Metadata } from "next";
import { RecapView } from "@/components/modules/recap/recap-view";

export const metadata: Metadata = { title: "Session Recap" };
export default function Page() {
  return <RecapView />;
}
