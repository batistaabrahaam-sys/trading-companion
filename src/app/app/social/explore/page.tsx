import { Suspense } from "react";
import type { Metadata } from "next";
import { Skeleton } from "@/components/ui/panel";
import { ExploreView } from "@/components/social/explore-view";

export const metadata: Metadata = { title: "Explore" };
export default function Page() {
  return (
    <Suspense fallback={<Skeleton className="h-11" />}>
      <ExploreView />
    </Suspense>
  );
}
