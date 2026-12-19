import type { Metadata } from "next";
import { LiveView } from "@/components/social/live/live-view";

export const metadata: Metadata = { title: "Live Rooms" };
export default function Page() {
  return <LiveView />;
}
