import type { Metadata } from "next";
import { ProgressView } from "@/components/modules/progress/progress-view";

export const metadata: Metadata = { title: "Mi progreso" };
export default function Page() {
  return <ProgressView />;
}
