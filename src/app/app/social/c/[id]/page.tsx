import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollectionView } from "@/components/social/profile/collection-view";

export const metadata: Metadata = { title: "Colección" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <CollectionView key={id} id={id} />;
}
