"use client";

import type * as PdfJs from "pdfjs-dist";

/**
 * Loads pdf.js only in the browser, with its worker bundled by Next
 * (`new Worker(new URL(...))`), so the main thread stays free while a large
 * book is parsed.
 */
let lib: Promise<typeof PdfJs> | null = null;

export function pdfjs(): Promise<typeof PdfJs> {
  if (!lib) {
    lib = import("pdfjs-dist").then((m) => {
      if (!m.GlobalWorkerOptions.workerPort) {
        m.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
      }
      return m;
    });
    lib.catch(() => (lib = null));
  }
  return lib;
}

export type PdfDoc = PdfJs.PDFDocumentProxy;

export async function openPdf(data: ArrayBuffer | Uint8Array): Promise<PdfDoc> {
  const m = await pdfjs();
  // pdf.js transfers the buffer to the worker: give it a copy
  const bytes = data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0));
  // copied there by scripts/pdfjs-assets.mjs: without them some fonts and scanned pages are not drawn
  const base = `${window.location.origin}/pdfjs/${m.version}`;
  return m.getDocument({
    data: bytes,
    enableXfa: false,
    cMapUrl: `${base}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${base}/standard_fonts/`,
    iccUrl: `${base}/iccs/`,
    wasmUrl: `${base}/wasm/`,
  }).promise;
}

/** Text of one page with line breaks where pdf.js marks the end of a line. */
export async function pageText(doc: PdfDoc, n: number): Promise<string> {
  const page = await doc.getPage(n);
  const content = await page.getTextContent();
  let out = "";
  for (const item of content.items) {
    if (!("str" in item)) continue;
    out += item.str;
    if (item.hasEOL) out += "\n";
  }
  page.cleanup();
  return out;
}
