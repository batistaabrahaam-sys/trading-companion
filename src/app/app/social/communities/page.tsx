import type { Metadata } from "next";
import { CommunitiesView } from "@/components/social/communities/communities-view";

export const metadata: Metadata = { title: "Comunidades" };
export default function Page() {
  return <CommunitiesView />;
}
