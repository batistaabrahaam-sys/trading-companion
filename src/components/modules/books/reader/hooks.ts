"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addReadingTime } from "@/lib/books/actions";
import { getFile, getText, saveText } from "@/lib/books/files";
import { extractText } from "@/lib/books/import";
import type { BookText } from "@/lib/books/idb";
import { buildBookIndex } from "@/lib/books/retrieval";
import type { Book } from "@/types/domain";

export type FileState = { kind: "loading" } | { kind: "ready"; blob: Blob } | { kind: "missing" } | { kind: "error" };

/** The book's file: device first, then the account copy. `reload` after re-linking. */
export function useBookFile(book: Book | null) {
  const [state, setState] = useState<FileState>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);
  const id = book?.id;
  useEffect(() => {
    if (!book) return;
    let live = true;
    void getFile(book).then((r) => {
      if (!live) return;
      setState(r.ok ? { kind: "ready", blob: r.blob } : r.reason === "missing" ? { kind: "missing" } : { kind: "error" });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, nonce, book?.storagePath]);
  return { state, reload: () => (setState({ kind: "loading" }), setNonce((n) => n + 1)) };
}

/** Extracted text (for search and the assistant); re-extracted from the file if this device has none. */
export function useBookText(book: Book | null, blob: Blob | null) {
  const [text, setText] = useState<BookText | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const id = book?.id;
  useEffect(() => {
    if (!book) return;
    let live = true;
    void (async () => {
      setStatus("loading");
      const cached = await getText(book.id);
      if (cached) {
        if (live) {
          setText(cached);
          setStatus("ready");
        }
        return;
      }
      if (!blob) return;
      try {
        const t = await extractText(blob, book.format, book.fileName);
        await saveText(book.id, t).catch(() => {});
        if (live) {
          setText(t);
          setStatus("ready");
        }
      } catch {
        if (live) setStatus("error");
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, blob]);
  const index = useMemo(() => (text ? buildBookIndex(text.pages) : null), [text]);
  return { text, index, status };
}

/**
 * Active reading time: counts a second only while the reader is visible and the
 * user did something in the last 2 minutes. Saved every 30 s and when leaving.
 */
export function useReadingTimer(bookId: string | null, active: boolean) {
  const last = useRef(0);
  const acc = useRef(0);
  useEffect(() => {
    last.current = Date.now();
  }, []);
  useEffect(() => {
    if (!bookId || !active) return;
    const flush = () => {
      if (acc.current >= 1) addReadingTime(bookId, acc.current);
      acc.current = 0;
    };
    const tick = setInterval(() => {
      if (document.visibilityState === "visible" && Date.now() - last.current < 120_000) acc.current += 1;
      if (acc.current >= 30) flush();
    }, 1000);
    const bump = () => (last.current = Date.now());
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      clearInterval(tick);
      flush();
      events.forEach((e) => window.removeEventListener(e, bump));
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
    };
  }, [bookId, active]);
  return () => (last.current = Date.now());
}
