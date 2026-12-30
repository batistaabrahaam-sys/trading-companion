import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoardEditor } from "@/components/modules/station/board-editor";

export const metadata: Metadata = { title: "Pizarra · Station" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { from } = await searchParams;
  const folder = typeof from === "string" ? /^folder:([0-9a-f-]{36})$/i.exec(from)?.[1] : null;
  return <BoardEditor id={id} back={folder ? `/app/station?tab=studio&folder=${folder}` : from === "studio" ? "/app/station?tab=studio" : "/app/station"} />;
}
