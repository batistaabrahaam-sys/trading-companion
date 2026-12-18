import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MessengerView } from "@/components/social/messages/messenger-view";

export const metadata: Metadata = { title: "Messenger" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <MessengerView id={id} />;
}
