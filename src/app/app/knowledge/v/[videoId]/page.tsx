import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WatchView } from "@/components/modules/knowledge/watch-view";

export const metadata: Metadata = { title: "Vídeo · ICT Knowledge" };
export default async function Page({ params, searchParams }: { params: Promise<{ videoId: string }>; searchParams: Promise<{ t?: string }> }) {
  const { videoId } = await params;
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) notFound();
  const { t } = await searchParams;
  const sec = t != null ? Number.parseInt(t, 10) : NaN;
  return <WatchView key={videoId} videoId={videoId} t={Number.isFinite(sec) && sec >= 0 ? sec : null} />;
}
