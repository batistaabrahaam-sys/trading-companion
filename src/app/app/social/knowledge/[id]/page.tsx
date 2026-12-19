import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EntryView } from "@/components/social/knowledge/entry-view";

export const metadata: Metadata = { title: "Knowledge" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <EntryView id={id} />;
}
