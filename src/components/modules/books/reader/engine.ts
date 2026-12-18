import type { Book, BookMark, BookReaderPrefs } from "@/types/domain";
import type { Position } from "@/lib/books/actions";

export interface Target {
  page?: number;
  href?: string;
  cfi?: string;
}

/** Commands the reader shell sends to the PDF / EPUB engine. */
export interface EngineHandle {
  next(): void;
  prev(): void;
  goTo(t: Target): void;
}

export interface Selection {
  text: string;
  page: number;
  cfi: string | null;
  /** PDF: rects relative to the page (0..1) */
  rects: BookMark["rects"];
  /** viewport position of the selection, to place the menu */
  anchor: { x: number; y: number; bottom: number };
}

export interface EngineProps {
  blob: Blob;
  book: Book;
  prefs: BookReaderPrefs;
  initial: { page: number; cfi: string | null };
  highlights: BookMark[];
  onLocation: (pos: Position) => void;
  onSelection: (sel: Selection | null) => void;
  onError: (msg: string) => void;
  /** tap in the middle of the page (shows / hides the bars in focus mode) */
  onTap: () => void;
  onActivity: () => void;
}

export const HL_COLOR: Record<string, string> = {
  yellow: "rgb(250 204 21 / 0.38)",
  green: "rgb(52 211 153 / 0.35)",
  blue: "rgb(96 165 250 / 0.35)",
  pink: "rgb(244 114 182 / 0.35)",
};

export const THEME_BG: Record<BookReaderPrefs["theme"], string> = {
  dark: "#0d1117",
  sepia: "#f3ead8",
  light: "#f7f7f5",
};
