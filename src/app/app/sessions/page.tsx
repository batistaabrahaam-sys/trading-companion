import type { Metadata } from "next";
import { SessionsView } from "@/components/modules/sessions/sessions-view";

export const metadata: Metadata = { title: "Session Planner" };
export default function Page() {
  return <SessionsView />;
}
