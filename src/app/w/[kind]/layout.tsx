import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { STUDIO_KINDS, WIDGET_INFO, isStudioKind } from "@/lib/widgets/config";

export function generateStaticParams() {
  return STUDIO_KINDS.map((kind) => ({ kind }));
}

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params;
  if (!isStudioKind(kind)) return {};
  return {
    title: WIDGET_INFO[kind].name,
    // its own manifest: "Add to Home screen" installs this compact view as a separate shortcut
    manifest: `/w/${kind}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: WIDGET_INFO[kind].name.replace(" Widget", ""), statusBarStyle: "black-translucent" },
    robots: { index: false },
  };
}

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!isStudioKind(kind)) notFound();
  return children;
}
