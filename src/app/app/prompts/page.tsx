import type { Metadata } from "next";
import { PromptsView } from "@/components/modules/prompts/prompts-view";

export const metadata: Metadata = { title: "Prompts del equipo" };
export default function Page() {
  return <PromptsView />;
}
