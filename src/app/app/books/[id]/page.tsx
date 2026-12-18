import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookReader } from "@/components/modules/books/reader/book-reader";

export const metadata: Metadata = { title: "Lector · Book Companion" };
const PANELS = ["toc", "marks", "notes", "ai"] as const;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string; panel?: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { p, panel } = await searchParams;
  const n = p != null ? Number.parseInt(p, 10) : NaN;
  return <BookReader key={id} id={id} initialPage={Number.isFinite(n) && n >= 1 ? n : null} initialPanel={PANELS.find((x) => x === panel) ?? null} />;
}
