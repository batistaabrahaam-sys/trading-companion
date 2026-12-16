import type { Metadata } from "next";
import { SettingsView } from "@/components/modules/settings/settings-view";

export const metadata: Metadata = { title: "Ajustes" };
export default function Page() {
  return <SettingsView />;
}
