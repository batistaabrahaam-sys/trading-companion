import type { Metadata } from "next";
import { OwnProfile } from "@/components/social/profile/own-profile";

export const metadata: Metadata = { title: "Perfil" };
export default function Page() {
  return <OwnProfile />;
}
