import type { Metadata } from "next";
import { ModerationView } from "@/components/social/moderation-view";

export const metadata: Metadata = { title: "Moderación" };
export default function Page() {
  return <ModerationView />;
}
