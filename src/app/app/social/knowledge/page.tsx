import { Suspense } from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/panel";
import { KnowledgeView } from "@/components/social/knowledge/knowledge-view";

export const metadata: Metadata = { title: "Knowledge" };
export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-40 rounded-3xl" />}>
      <KnowledgeView />
    </Suspense>
  );
}
