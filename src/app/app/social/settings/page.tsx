import type { Metadata } from "next";
import { SettingsView } from "@/components/social/settings-view";

export const metadata: Metadata = { title: "Privacidad y ajustes" };
export default function Page() {
  return <SettingsView />;
}
