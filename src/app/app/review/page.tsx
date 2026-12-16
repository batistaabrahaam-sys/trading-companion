import type { Metadata } from "next";
import { ReviewView } from "@/components/modules/review/review-view";

export const metadata: Metadata = { title: "Weekly Review" };
export default function Page() {
  return <ReviewView />;
}
