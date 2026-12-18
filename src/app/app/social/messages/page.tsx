import type { Metadata } from "next";
import { MessengerView } from "@/components/social/messages/messenger-view";

export const metadata: Metadata = { title: "Messenger" };
export default function Page() {
  return <MessengerView />;
}
