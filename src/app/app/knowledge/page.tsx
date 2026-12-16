import type { Metadata } from "next";
import { KnowledgeHome } from "@/components/modules/knowledge/knowledge-home";

export const metadata: Metadata = { title: "ICT Knowledge Engine" };
export default function Page() {
  return <KnowledgeHome />;
}
