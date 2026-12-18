import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProfileView } from "@/components/social/profile/profile-view";

export const metadata: Metadata = { title: "Perfil" };
export default async function Page({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const name = decodeURIComponent(username).toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(name)) notFound();
  return <ProfileView key={name} username={name} />;
}
