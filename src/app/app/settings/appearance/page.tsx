import type { Metadata } from "next";
import { AppearanceStudio } from "@/components/modules/settings/appearance-studio";

export const metadata: Metadata = { title: "Apariencia y Personalización" };
export default function Page() {
  return <AppearanceStudio />;
}
