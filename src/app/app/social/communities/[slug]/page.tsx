import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Skeleton } from "@/components/ui/panel";
import { CommunityView } from "@/components/social/communities/community-view";

export const metadata: Metadata = { title: "Comunidad" };
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) notFound();
  return (
    <Suspense fallback={<Skeleton className="h-44 rounded-3xl" />}>
      <CommunityView slug={slug} />
    </Suspense>
  );
}
