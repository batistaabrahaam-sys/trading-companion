import type { Metadata } from "next";
import { WidgetStudio } from "@/components/modules/widgets/widget-studio";

export const metadata: Metadata = { title: "Widget Studio" };
export default function Page() {
  return <WidgetStudio />;
}
