import type { Metadata } from "next";
import { CreatorView } from "@/components/modules/knowledge/creator-view";

export const metadata: Metadata = { title: "Creador · ICT Knowledge" };
export default async function Page({ params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params;
  return <CreatorView id={decodeURIComponent(ref)} />;
}
