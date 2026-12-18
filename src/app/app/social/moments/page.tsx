import type { Metadata } from "next";
import { MomentsView } from "@/components/social/moments/moments-view";

export const metadata: Metadata = { title: "Moments" };
export default function Page() {
  return <MomentsView />;
}
