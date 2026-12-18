import type { Metadata } from "next";
import { BookLibrary } from "@/components/modules/books/book-library";

export const metadata: Metadata = { title: "Book Companion" };
export default function Page() {
  return <BookLibrary />;
}
