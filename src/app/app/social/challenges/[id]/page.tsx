import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChallengeView } from "@/components/social/challenges/challenge-view";

export const metadata: Metadata = { title: "Reto" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <ChallengeView id={id} />;
}
