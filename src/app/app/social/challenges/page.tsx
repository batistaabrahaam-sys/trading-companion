import type { Metadata } from "next";
import { ChallengesView } from "@/components/social/challenges/challenges-view";

export const metadata: Metadata = { title: "Challenges" };
export default function Page() {
  return <ChallengesView />;
}
