import type { Metadata } from "next";
import { CalendarView } from "@/components/modules/calendar/calendar-view";

export const metadata: Metadata = { title: "Calendario" };
export default function Page() {
  return <CalendarView />;
}
