import type { Metadata } from "next";
import { NotificationsView } from "@/components/social/notifications-view";

export const metadata: Metadata = { title: "Notificaciones" };
export default function Page() {
  return <NotificationsView />;
}
