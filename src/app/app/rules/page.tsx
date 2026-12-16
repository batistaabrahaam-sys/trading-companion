import type { Metadata } from "next";
import { RulesView } from "@/components/modules/rules/rules-view";

export const metadata: Metadata = { title: "Rule Keeper" };
export default function Page() {
  return <RulesView />;
}
