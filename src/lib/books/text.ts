import { norm } from "@/lib/knowledge/text";
import type { BookCategory, BookTocItem } from "@/types/domain";

/**
 * Pure text helpers for imported books: cleaning the extracted text (repeated
 * headers, footers, page numbers, download watermarks), finding chapter headings
 * when the file has no index, and a readable title from the file name.
 * Nothing here invents content: everything comes from the file itself.
 */

export const CATEGORY_LABEL: Record<BookCategory, string> = {
  psicologia: "Psicología",
  estrategia: "Estrategia",
  finanzas: "Finanzas",
  desarrollo: "Desarrollo Personal",
  otros: "Otros",
};
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as BookCategory[];

/** Lines added by document-sharing sites; never part of the book. */
const WATERMARK = /\b(descargado por|downloaded by|studocu|lomoarcpsd|scribd)\b/i;

const isPageNumber = (line: string) =>
  /^(p[aá]g(ina)?\.?\s*)?[-–—]?\s*\d{1,4}\s*[-–—]?$/i.test(line.trim()) || /^\d{1,4}\s*(\/|de|of)\s*\d{1,4}$/i.test(line.trim());

/**
 * Removes lines that repeat on many pages (running headers / footers), page
 * numbers and download watermarks. `pages` are raw page texts with "\n" lines.
 */
export function cleanPages(pages: string[]): string[] {
  const lines = pages.map((p) =>
    p
      .split("\n")
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean),
  );
  // a line (ignoring digits) seen on >= 30% of pages (min 4) is a header/footer
  const key = (l: string) => norm(l).replace(/\d+/g, "#");
  const count = new Map<string, number>();
  for (const ls of lines) for (const k of new Set(ls.map(key))) if (k.length >= 3) count.set(k, (count.get(k) ?? 0) + 1);
  const limit = Math.max(4, Math.ceil(pages.length * 0.3));
  return lines.map((ls) =>
    ls
      .filter((l) => !WATERMARK.test(l) && !isPageNumber(l) && (count.get(key(l)) ?? 0) < limit)
      .join("\n")
      .trim(),
  );
}

const NUM_WORD =
  "uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|primero|segundo|tercero|cuarto|quinto|sexto|s[eé]ptimo|octavo|noveno|d[eé]cimo|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve";
// a heading starts the line with a capital letter ("Capítulo 3", "CAPÍTULO 5", "Parte II", "Chapter 4: …")
const HEADING = new RegExp(
  `^(?:(Cap[ií]tulo|CAP[IÍ]TULO|Chapter|CHAPTER|Lecci[oó]n|LECCI[OÓ]N)|(Parte|PARTE|Part|PART))\\s+(\\d{1,3}|[IVXLC]{1,7}|${NUM_WORD}|${NUM_WORD.toUpperCase()})\\b\\s*[.:–—-]*\\s*(.{0,90})$`,
);
const keyOf = (t: string) => norm(t).replace(/[:%]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Chapter headings found in the text ("Capítulo 3", "PARTE II", "Chapter 4: …").
 * Used only when the file has no outline of its own. Lines of a table of
 * contents (dot leaders, trailing page numbers) are ignored.
 */
export function detectChapters(pages: string[]): BookTocItem[] {
  const out: BookTocItem[] = [];
  pages.forEach((text, i) => {
    const lines = text.split("\n");
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j].trim();
      if (line.length > 100 || /\.{4,}|…{2,}/.test(line)) continue;
      const m = HEADING.exec(line);
      // "Capítulo 3 El método 45": a contents line with its page number
      if (!m || (m[4] && /\s\d{1,4}$/.test(m[4]))) continue;
      let title = line.replace(/[.:\s]+$/, "");
      const next = lines[j + 1]?.trim() ?? "";
      // "Capítulo 1" alone on its line: the chapter name is usually on the next one
      if (!m[4]?.trim() && next && next.length <= 90 && /^[¿¡"«\p{Lu}]/u.test(next) && !HEADING.test(next)) title = `${title}: ${next.replace(/[.\s]+$/, "")}`;
      const level = m[2] ? 0 : 1;
      const last = out[out.length - 1];
      if (!last || keyOf(last.title) !== keyOf(title)) out.push({ title: title.slice(0, 120), page: i + 1, href: null, level });
    }
  });
  // a title seen twice (contents page, then the chapter itself): keep the later page
  const lastIdx = new Map<string, number>();
  out.forEach((t, i) => lastIdx.set(keyOf(t.title), i));
  const list = out.filter((t, i) => lastIdx.get(keyOf(t.title)) === i);
  // without "Parte" headings every chapter is top level
  return list.some((t) => t.level === 0) ? list : list.map((t) => ({ ...t, level: 0 }));
}

/** "3db02edd-El_trader_disciplinado.pdf" -> "El trader disciplinado" */
export function titleFromFileName(name: string): string {
  return name
    .replace(/\.(pdf|epub)$/i, "")
    .replace(/^[0-9a-f]{8}-/i, "")
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Metadata titles that are not real titles ("Microsoft Word - doc1.docx", "untitled"). */
export function usableTitle(t: string | null | undefined): string | null {
  const s = (t ?? "").replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 200) return null;
  if (/^(microsoft (word|powerpoint)|untitled|sin t[ií]tulo|documento\d*|document\d*)\b/i.test(s)) return null;
  if (/\.(docx?|pdf|indd|odt|rtf|pages)$/i.test(s)) return null;
  return s;
}

/** An explicit author line on the first pages ("Por Mark Douglas", "Autor: …"). */
export function authorFromText(pages: string[]): string | null {
  for (const text of pages.slice(0, 3)) {
    for (const line of text.split("\n").slice(0, 40)) {
      const m = /^(?:por|by|autor(?:a)?\s*:|escrito por)\s+([\p{Lu}][\p{L}.'-]+(?:\s+[\p{Lu}][\p{L}.'-]+){1,3})\s*$/u.exec(line.trim());
      if (m) return m[1];
    }
  }
  return null;
}

/** Splits a page into passages of at most `max` characters, on paragraph / sentence ends. */
export function splitPassages(text: string, max = 1400): string[] {
  const out: string[] = [];
  let cur = "";
  for (const para of text.split(/\n+/)) {
    const parts = para.length > max ? (para.match(new RegExp(`[^.!?]{1,${max}}[.!?]*\\s*`, "g")) ?? [para]) : [para];
    for (const p of parts) {
      if (cur && cur.length + p.length + 1 > max) {
        out.push(cur.trim());
        cur = "";
      }
      cur += (cur ? "\n" : "") + p;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Title of the chapter that contains `page`, from the book's index. */
export function chapterAt(toc: BookTocItem[], page: number): BookTocItem | null {
  let hit: BookTocItem | null = null;
  for (const t of toc) {
    if (t.page == null) continue;
    if (t.page <= page && (!hit || t.page >= (hit.page ?? 0))) hit = t;
  }
  return hit;
}

/** Page range [from, to] of the chapter containing `page` (to = start of next chapter - 1). */
export function chapterRange(toc: BookTocItem[], page: number, pageCount: number): [number, number] {
  const ch = chapterAt(toc, page);
  if (!ch?.page) return [Math.max(1, page - 4), Math.min(pageCount, page + 4)];
  const next = toc
    .filter((t) => t.page != null && t.page > ch.page!)
    .map((t) => t.page!)
    .sort((a, b) => a - b)[0];
  return [ch.page, Math.min(pageCount, next ? next - 1 : pageCount)];
}

export function fmtDuration(sec: number): string {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min`;
}
