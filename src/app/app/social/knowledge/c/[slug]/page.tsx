import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConceptView } from "@/components/social/knowledge/concept-view";

export const metadata: Metadata = { title: "Concepto" };
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!/^[a-z0-9-]{2,40}$/.test(slug)) notFound();
  return <ConceptView slug={slug} />;
}
