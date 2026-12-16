import type { Metadata } from "next";
import { ToolsView } from "@/components/modules/tools/tools-view";

export const metadata: Metadata = { title: "Herramientas" };
export default function Page() {
  return <ToolsView />;
}
