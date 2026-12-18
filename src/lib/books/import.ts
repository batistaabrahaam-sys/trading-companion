"use client";

import type { BookCategory, BookFormat, BookTocItem } from "@/types/domain";
import { openPdf, pageText, type PdfDoc } from "./pdf";
import type { BookText } from "./idb";
import { authorFromText, cleanPages, detectChapters, titleFromFileName, usableTitle } from "./text";

/**
 * Import of a PDF / EPUB the user selects on their device. Everything runs in
 * the browser: the file is validated by its content (not only its name), and
 * title, author, index, cover and text are read from the file when present.
 * Missing fields stay empty for the user to fill in; nothing is made up.
 */

export const MAX_FILE_BYTES = 100 * 1024 * 1024;
export const ACCEPT = ".pdf,.epub,application/pdf,application/epub+zip";

export class ImportError extends Error {}

export interface ImportDraft {
  key: string;
  file: File;
  format: BookFormat;
  hash: string;
  title: string;
  author: string;
  description: string;
  category: BookCategory;
  coverDataUrl: string | null;
  pageCount: number;
  toc: BookTocItem[];
  text: BookText;
  hasText: boolean;
  warnings: string[];
}

export async function sha256(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Format from the file's first bytes. */
export function sniffFormat(head: Uint8Array): BookFormat | null {
  const ascii = new TextDecoder("latin1").decode(head.slice(0, 1024));
  if (ascii.includes("%PDF-")) return "pdf";
  if (head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) return "epub";
  return null;
}

export function validateFile(file: File) {
  if (!file.size) throw new ImportError("El archivo está vacío.");
  if (file.size > MAX_FILE_BYTES) throw new ImportError(`El archivo supera el máximo de ${MAX_FILE_BYTES / 1024 / 1024} MB.`);
  if (!/\.(pdf|epub)$/i.test(file.name) && !/^application\/(pdf|epub\+zip)$/.test(file.type)) {
    throw new ImportError("Formato no admitido: solo PDF o EPUB.");
  }
}

/* --------------------------------- covers --------------------------------- */

const COVER_W = 300;

function canvasToJpeg(canvas: HTMLCanvasElement): string {
  for (const q of [0.75, 0.6, 0.45]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length < 70_000) return url;
  }
  return canvas.toDataURL("image/jpeg", 0.35);
}

function isBlank(canvas: HTMLCanvasElement): boolean {
  const ctx = canvas.getContext("2d");
  if (!ctx) return false;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4 * 16) if (data[i] + data[i + 1] + data[i + 2] < 720) dark++;
  return dark / (data.length / (4 * 16)) < 0.004;
}

/** Downscales any image the browser can decode (user-chosen cover, EPUB cover). */
export async function imageToCover(src: Blob | string): Promise<string> {
  const url = typeof src === "string" ? src : URL.createObjectURL(src);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    const scale = Math.min(1, COVER_W / img.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvasToJpeg(canvas);
  } catch {
    throw new ImportError("No se pudo leer la imagen de portada.");
  } finally {
    if (typeof src !== "string") URL.revokeObjectURL(url);
  }
}

/** Cover sheets added by document-sharing sites are not the book's cover. */
const SERVICE_SHEET = /studocu|scribd|descargado por|downloaded by/i;

async function pdfCover(doc: PdfDoc): Promise<string | null> {
  for (const n of [1, 2]) {
    if (n > doc.numPages) break;
    if (n === 1 && doc.numPages > 1 && SERVICE_SHEET.test(await pageText(doc, 1).catch(() => ""))) continue;
    const page = await doc.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: COVER_W / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    page.cleanup();
    if (!isBlank(canvas) || n === 2) return canvasToJpeg(canvas);
  }
  return null;
}

/* ---------------------------------- PDF ----------------------------------- */

interface OutlineNode {
  title: string;
  dest: string | unknown[] | null;
  items?: OutlineNode[];
}

async function pdfOutline(doc: PdfDoc): Promise<BookTocItem[]> {
  const outline = ((await doc.getOutline().catch(() => null)) ?? []) as OutlineNode[];
  const out: BookTocItem[] = [];
  const walk = async (nodes: OutlineNode[], level: number) => {
    for (const n of nodes) {
      let page: number | null = null;
      try {
        const dest = typeof n.dest === "string" ? await doc.getDestination(n.dest) : n.dest;
        const ref = Array.isArray(dest) ? dest[0] : null;
        if (ref && typeof ref === "object") page = (await doc.getPageIndex(ref as never)) + 1;
        else if (typeof ref === "number") page = ref + 1;
      } catch {
        page = null;
      }
      const title = (n.title ?? "").replace(/\s+/g, " ").trim();
      if (title) out.push({ title: title.slice(0, 160), page, href: null, level });
      if (n.items?.length && level < 2) await walk(n.items, level + 1);
    }
  };
  await walk(outline, 0);
  return out.filter((t) => t.page != null);
}

async function analyzePdf(buf: ArrayBuffer, file: File, onProgress: (r: number) => void): Promise<Omit<ImportDraft, "key" | "file" | "hash" | "category">> {
  let doc: PdfDoc;
  try {
    doc = await openPdf(buf);
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === "PasswordException") throw new ImportError("El PDF está protegido con contraseña. Quita la protección e inténtalo de nuevo.");
    throw new ImportError("El PDF está dañado o no es válido.");
  }
  try {
    const meta = (await doc.getMetadata().catch(() => null))?.info as { Title?: string; Author?: string; Subject?: string } | undefined;
    const raw: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      raw.push(await pageText(doc, n).catch(() => ""));
      if (n % 5 === 0 || n === doc.numPages) onProgress(n / doc.numPages);
    }
    const pages = cleanPages(raw);
    const chars = pages.reduce((a, p) => a + p.length, 0);
    const hasText = chars / doc.numPages >= 40;
    const outline = await pdfOutline(doc);
    const toc = outline.length ? outline : detectChapters(pages);
    const cover = await pdfCover(doc).catch(() => null);
    const warnings: string[] = [];
    if (!hasText) warnings.push("Este PDF no tiene texto seleccionable (parece escaneado): podrás leerlo, pero el asistente de IA no podrá consultarlo.");
    return {
      format: "pdf",
      title: usableTitle(meta?.Title) ?? titleFromFileName(file.name),
      author: (meta?.Author ?? "").trim().slice(0, 160) || authorFromText(pages) || "",
      description: (meta?.Subject ?? "").trim().slice(0, 600),
      coverDataUrl: cover,
      pageCount: doc.numPages,
      toc,
      text: { version: 1, pages },
      hasText,
      warnings,
    };
  } finally {
    void doc.destroy();
  }
}

/* ---------------------------------- EPUB ---------------------------------- */

interface EpubSection {
  href: string;
  load: (req: unknown) => Promise<unknown>;
  unload: () => void;
  document?: Document;
}
interface EpubNav {
  href: string;
  label: string;
  subitems?: EpubNav[];
}

const stripHtml = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function analyzeEpub(buf: ArrayBuffer, file: File, onProgress: (r: number) => void): Promise<Omit<ImportDraft, "key" | "file" | "hash" | "category">> {
  const ePub = (await import("epubjs")).default;
  const book = ePub(buf.slice(0));
  try {
    await book.ready;
  } catch {
    book.destroy();
    throw new ImportError("El EPUB está dañado o no es válido.");
  }
  try {
    const meta = await book.loaded.metadata;
    const nav = await book.loaded.navigation;
    const sections = (book.spine as unknown as { spineItems: EpubSection[] }).spineItems ?? [];
    if (!sections.length) throw new ImportError("El EPUB no contiene capítulos legibles.");
    const raw: string[] = [];
    const hrefs: string[] = [];
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i];
      let text = "";
      try {
        await s.load(book.load.bind(book));
        const body = s.document?.body;
        if (body) {
          body.querySelectorAll("p, div, h1, h2, h3, h4, h5, h6, li, br, blockquote").forEach((el) => el.append("\n"));
          text = body.textContent ?? "";
        }
      } catch {
        text = "";
      } finally {
        s.unload();
      }
      raw.push(text);
      hrefs.push(s.href);
      onProgress((i + 1) / sections.length);
    }
    const pages = cleanPages(raw);
    const hasText = pages.some((p) => p.length > 200);
    const indexOf = (href: string) => {
      const base = href.split("#")[0];
      const i = hrefs.findIndex((h) => h === base || h.endsWith("/" + base) || base.endsWith("/" + h) || h.endsWith(base));
      return i >= 0 ? i + 1 : null;
    };
    const toc: BookTocItem[] = [];
    const walk = (items: EpubNav[], level: number) => {
      for (const it of items) {
        const title = (it.label ?? "").replace(/\s+/g, " ").trim();
        if (title) toc.push({ title: title.slice(0, 160), page: indexOf(it.href), href: it.href, level });
        if (it.subitems?.length && level < 2) walk(it.subitems, level + 1);
      }
    };
    walk((nav?.toc ?? []) as EpubNav[], 0);
    let cover: string | null = null;
    try {
      const url = await book.coverUrl();
      if (url) cover = await imageToCover(url);
    } catch {
      cover = null;
    }
    const warnings: string[] = [];
    if (!hasText) warnings.push("No se encontró texto en este EPUB: el asistente de IA no podrá consultarlo.");
    return {
      format: "epub",
      title: usableTitle(meta?.title) ?? titleFromFileName(file.name),
      author: (meta?.creator ?? "").trim().slice(0, 160),
      description: stripHtml(meta?.description ?? "").slice(0, 600),
      coverDataUrl: cover,
      pageCount: sections.length,
      toc,
      text: { version: 1, pages, hrefs },
      hasText,
      warnings,
    };
  } finally {
    book.destroy();
  }
}

/* --------------------------------- entry ---------------------------------- */

export async function analyzeFile(file: File, onProgress: (r: number) => void = () => {}): Promise<ImportDraft> {
  validateFile(file);
  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch {
    throw new ImportError("No se pudo leer el archivo desde tu dispositivo.");
  }
  const format = sniffFormat(new Uint8Array(buf, 0, Math.min(buf.byteLength, 1024)));
  if (!format) throw new ImportError("El contenido no es un PDF ni un EPUB válido.");
  if (format === "epub") {
    const head = new TextDecoder("latin1").decode(new Uint8Array(buf, 0, Math.min(buf.byteLength, 200)));
    if (!head.includes("application/epub+zip") && !/\.epub$/i.test(file.name)) throw new ImportError("El archivo ZIP no es un EPUB.");
  }
  const hash = await sha256(buf);
  const info = format === "pdf" ? await analyzePdf(buf, file, onProgress) : await analyzeEpub(buf, file, onProgress);
  return { ...info, key: hash.slice(0, 16), file, hash, category: "otros" };
}

/** Re-extracts the text of a book already in the library (e.g. on another device). */
export async function extractText(blob: Blob, format: BookFormat, name: string, onProgress: (r: number) => void = () => {}): Promise<BookText> {
  const buf = await blob.arrayBuffer();
  const file = new File([blob], name);
  const info = format === "pdf" ? await analyzePdf(buf, file, onProgress) : await analyzeEpub(buf, file, onProgress);
  return info.text;
}
