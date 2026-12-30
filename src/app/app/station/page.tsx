import type { Metadata } from "next";
import { StationView } from "@/components/modules/station/station-view";

export const metadata: Metadata = { title: "Station" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; folder?: string }> }) {
  const { tab, folder } = await searchParams;
  return <StationView initialTab={tab === "studio" ? "studio" : "boards"} initialFolder={typeof folder === "string" ? folder : null} />;
}
