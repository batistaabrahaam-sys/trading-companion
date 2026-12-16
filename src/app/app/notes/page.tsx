import type { Metadata } from "next";
import { NotesView } from "@/components/modules/notes/notes-view";

export const metadata: Metadata = { title: "Quick Notes" };
export default function Page() {
  return <NotesView />;
}
