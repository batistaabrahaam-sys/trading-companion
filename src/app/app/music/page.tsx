import type { Metadata } from "next";
import { MusicStudio } from "@/components/modules/music/music-studio";

export const metadata: Metadata = { title: "Music Studio" };
export default function Page() {
  return <MusicStudio />;
}
