import { buildIndex, score, type Index } from "@/lib/knowledge/rag";
import type { Chunk } from "@/lib/knowledge/transcript";
import type { BookTocItem } from "@/types/domain";
import { chapterAt, splitPassages } from "./text";

/**
 * Retrieval for the reading assistant: the book's pages are split into short
 * passages and ranked on the device with the same BM25 used by ICT Knowledge.
 * Only the selected passages (with their page) are sent to the server.
 */

export type BookAiMode = "ask" | "explain" | "simplify" | "example" | "apply" | "summary" | "concepts";

export interface Passage {
  page: number;
  chapter: string | null;
  text: string;
}

export interface BookIndex {
  index: Index;
  pageCount: number;
}

export function buildBookIndex(pages: string[]): BookIndex {
  const chunks: Chunk[] = [];
  pages.forEach((text, p) => {
    for (const t of splitPassages(text)) chunks.push({ i: chunks.length, start: p + 1, end: p + 1, text: t });
  });
  return { index: buildIndex(chunks), pageCount: pages.length };
}

export interface SelectOptions {
  mode: BookAiMode;
  page: number;
  selection?: string | null;
  /** inclusive page range of the current chapter (summaries, key concepts) */
  range?: [number, number] | null;
  toc: BookTocItem[];
  budget?: number;
}

export function selectPassages(bi: BookIndex, query: string, opts: SelectOptions): Passage[] {
  const { mode, page, selection, range, toc, budget = 24_000 } = opts;
  const { chunks } = bi.index;
  if (!chunks.length) return [];
  const picked = new Map<number, number>();
  const add = (c: Chunk, p: number) => picked.set(c.i, Math.max(picked.get(c.i) ?? 0, p));

  const chapterScope = (mode === "summary" || mode === "concepts") && !!range;
  if (chapterScope) {
    // a chapter summary only reads that chapter (evenly sampled when it is long)
    const inRange = chunks.filter((c) => c.start >= range[0] && c.start <= range[1]);
    const size = inRange.reduce((n, c) => n + c.text.length, 0);
    const step = Math.max(1, Math.ceil(size / budget));
    inRange.forEach((c, i) => i % step === 0 && add(c, 20));
  }
  // the page being read (and its neighbours when a passage is selected)
  for (const c of chunks) {
    if (c.start === page) add(c, selection ? 60 : 4);
    else if (selection && Math.abs(c.start - page) === 1) add(c, 8);
  }
  const q = [query, selection ?? ""].join(" ");
  if (!chapterScope)
    score(bi.index, q)
      .map((s, i) => [s, i] as const)
      .filter(([s]) => s > 0)
      .sort((a, b) => b[0] - a[0])
      .slice(0, 8)
      .forEach(([s, i]) => {
        add(chunks[i], 10 + s);
        if (chunks[i + 1]?.start === chunks[i].start) add(chunks[i + 1], s / 3);
      });

  const order = [...picked.entries()].sort((a, b) => b[1] - a[1]);
  const keep: Chunk[] = [];
  let used = 0;
  for (const [i] of order) {
    const c = chunks[i];
    if (used + c.text.length > budget && keep.length) continue;
    keep.push(c);
    used += c.text.length;
    if (keep.length >= 60) break;
  }
  return keep.sort((a, b) => a.i - b.i).map((c) => ({ page: c.start, chapter: chapterAt(toc, c.start)?.title ?? null, text: c.text.slice(0, 4000) }));
}
