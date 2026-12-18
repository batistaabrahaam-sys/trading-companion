"use client";

import type { BookAnswer } from "./ai-types";
import type { BookAiMode, Passage } from "./retrieval";

export interface AskPayload {
  book: { title: string; author: string; format: "pdf" | "epub"; pageCount: number };
  passages: Passage[];
  selection: { text: string; page: number } | null;
  scope: { chapter: string | null; from: number; to: number } | null;
  messages: { role: "user" | "assistant"; content: string }[];
  mode: BookAiMode;
  page: number | null;
}

export async function askBook(payload: AskPayload, signal?: AbortSignal): Promise<BookAnswer> {
  let res: Response;
  try {
    res = await fetch("/api/books/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload), signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new Error("Sin conexión con el servidor.");
  }
  const data = (await res.json().catch(() => ({}))) as { answer?: BookAnswer; error?: string };
  if (!res.ok || !data.answer) throw new Error(data.error ?? "La IA no respondió.");
  return data.answer;
}

/** Plain-text version of an answer, used for the chat history and "save as note". */
export function answerToText(a: BookAnswer): string {
  const parts: string[] = [];
  if (a.from_book.explanation) parts.push(`Según el libro: ${a.from_book.explanation}`);
  for (const r of a.from_book.references) if (r.quote) parts.push(`«${r.quote}» (pág. ${r.page})`);
  if (a.assistant_explanation) parts.push(`Explicación del asistente: ${a.assistant_explanation}`);
  if (a.example) parts.push(`Ejemplo: ${a.example}`);
  return parts.join("\n\n");
}
