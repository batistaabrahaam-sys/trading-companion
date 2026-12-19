import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RoomView } from "@/components/social/live/room-view";

export const metadata: Metadata = { title: "Sala en directo" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <RoomView id={id} />;
}
