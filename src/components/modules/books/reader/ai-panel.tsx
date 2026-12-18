"use client";

import { useEffect, useRef, useState } from "react";
import { BookOpen, Bot, Eraser, Info, Lightbulb, Loader2, NotebookPen, Quote, SendHorizontal, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { askBook, answerToText } from "@/lib/books/ai";
import type { BookAnswer } from "@/lib/books/ai-types";
import { addNote } from "@/lib/books/actions";
import { selectPassages, type BookAiMode, type BookIndex } from "@/lib/books/retrieval";
import { chapterAt, chapterRange } from "@/lib/books/text";
import { useKnowledgeStatus } from "@/components/modules/knowledge/hooks";
import { MissingKey } from "@/components/modules/knowledge/shared";
import type { Book } from "@/types/domain";

type Msg =
  | { id: string; role: "user"; content: string; quote: string | null }
  | { id: string; role: "assistant"; answer: BookAnswer; question: string }
  | { id: string; role: "error"; content: string };

export interface AiRequest {
  mode: BookAiMode;
  selection: { text: string; page: number } | null;
  /** send right away (quick actions from the selection menu) */
  send: boolean;
  nonce: number;
}

const ACTION_LABEL: Record<BookAiMode, string> = {
  ask: "Pregunta",
  explain: "Explícame este fragmento",
  simplify: "Explícalo de forma más simple",
  example: "Dame un ejemplo práctico",
  apply: "¿Cómo aplico esto en mi trading?",
  summary: "Resume este capítulo",
  concepts: "¿Cuáles son los conceptos clave de este capítulo?",
};

// conversations survive closing the panel (per book, this tab only)
const threads = new Map<string, Msg[]>();

export function AiPanel({
  book,
  index,
  textStatus,
  page,
  request,
  onGoTo,
}: {
  book: Book;
  index: BookIndex | null;
  textStatus: string;
  page: number;
  request: AiRequest | null;
  onGoTo: (page: number) => void;
}) {
  const status = useKnowledgeStatus();
  const [msgs, setMsgs] = useState<Msg[]>(() => threads.get(book.id) ?? []);
  const [input, setInput] = useState("");
  const [attached, setAttached] = useState<{ text: string; page: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const handled = useRef(0);

  useEffect(() => {
    threads.set(book.id, msgs);
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: "smooth" });
  }, [msgs, book.id]);
  useEffect(() => () => abort.current?.abort(), []);

  const send = async (mode: BookAiMode, question: string, selection: { text: string; page: number } | null) => {
    if (busy) return;
    const q = question.trim() || ACTION_LABEL[mode];
    const range = mode === "summary" || mode === "concepts" ? chapterRange(book.toc, page, book.pageCount) : null;
    const chapter = chapterAt(book.toc, page)?.title ?? null;
    const passages = index ? selectPassages(index, q, { mode, page, selection: selection?.text ?? null, range, toc: book.toc }) : [];
    const user: Msg = { id: crypto.randomUUID(), role: "user", content: q, quote: selection?.text ?? null };
    const history = msgs
      .filter((m) => m.role !== "error")
      .slice(-8)
      .map((m) =>
        m.role === "user"
          ? { role: "user" as const, content: m.content }
          : { role: "assistant" as const, content: answerToText((m as Extract<Msg, { role: "assistant" }>).answer).slice(0, 7900) || "(sin respuesta)" },
      );
    setMsgs((m) => [...m, user]);
    setInput("");
    setAttached(null);
    setBusy(true);
    abort.current = new AbortController();
    try {
      const answer = await askBook(
        {
          book: { title: book.title, author: book.author, format: book.format, pageCount: book.pageCount },
          passages,
          selection,
          scope: range ? { chapter, from: range[0], to: range[1] } : null,
          messages: [...history, { role: "user", content: q }],
          mode,
          page,
        },
        abort.current.signal,
      );
      setMsgs((m) => [...m, { id: crypto.randomUUID(), role: "assistant", answer, question: q }]);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMsgs((m) => [...m, { id: crypto.randomUUID(), role: "error", content: (e as Error).message }]);
    } finally {
      setBusy(false);
    }
  };

  // requests coming from the selection menu / library card
  useEffect(() => {
    if (!request || request.nonce === handled.current) return;
    handled.current = request.nonce;
    if (request.send) void send(request.mode, "", request.selection);
    else setAttached(request.selection);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const saveNote = (m: Extract<Msg, { role: "assistant" }>) => {
    addNote({
      bookId: book.id,
      page,
      chapter: chapterAt(book.toc, page)?.title ?? null,
      cfi: null,
      kind: "concept",
      content: `${m.question}\n\n${answerToText(m.answer)}`,
      quote: null,
    });
    toast.success("Guardado en Mis notas");
  };

  if (status && !status.ai) {
    return (
      <div className="p-3">
        <MissingKey name="ANTHROPIC_API_KEY" what="El asistente de lectura usa la API de Claude desde el servidor." />
      </div>
    );
  }

  const noText = textStatus === "ready" && index && !index.index.chunks.length;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={list} className="scrollbar-thin min-h-0 flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
        {!msgs.length && (
          <div className="space-y-3">
            <div className="glass-inset rounded-xl p-3 text-[12.5px] leading-relaxed text-muted">
              <p className="mb-1 flex items-center gap-1.5 font-medium text-fg">
                <Bot className="size-4 text-violet" /> Asistente de lectura
              </p>
              Pregunta sobre el libro o selecciona un texto. Respondo con las páginas del libro, cito la página y separo lo que dice el autor de mi explicación.
              Si no está en el libro, te lo diré.
            </div>
            {noText && <p className="text-[12px] text-orange">Este libro no tiene texto legible (¿PDF escaneado?): no puedo consultar su contenido.</p>}
            {textStatus === "loading" && (
              <p className="flex items-center gap-2 text-[12px] text-muted">
                <Loader2 className="size-3.5 animate-spin" /> Preparando el texto del libro…
              </p>
            )}
          </div>
        )}
        {msgs.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-6 rounded-2xl rounded-br-md bg-accent/15 p-3 text-[13px] text-fg">
              {m.quote && <p className="mb-1.5 line-clamp-3 border-l-2 border-accent/50 pl-2 text-[12px] text-fg/70 italic">«{m.quote}»</p>}
              {m.content}
            </div>
          ) : m.role === "error" ? (
            <p key={m.id} role="alert" className="rounded-xl border border-danger/25 bg-danger/10 p-2.5 text-[12.5px] text-danger">
              {m.content}
            </p>
          ) : (
            <div key={m.id} className="glass-inset space-y-3 rounded-2xl rounded-bl-md p-3">
              <Answer a={m.answer} unit={book.format === "pdf" ? "pág." : "sección"} onGoTo={onGoTo} onAsk={(q) => void send("ask", q, null)} />
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => saveNote(m)}>
                  <NotebookPen /> Guardar como nota
                </Button>
              </div>
            </div>
          ),
        )}
        {busy && (
          <div className="glass-inset flex items-center gap-2 rounded-2xl p-3 text-[12.5px] text-muted" role="status">
            <Loader2 className="size-4 animate-spin" /> Leyendo las páginas…
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-white/6 p-3">
        {attached && (
          <div className="flex items-start gap-2 rounded-xl border border-accent/25 bg-accent/[0.07] p-2 text-[12px]">
            <Quote className="mt-0.5 size-3 shrink-0 text-accent" />
            <p className="line-clamp-3 min-w-0 flex-1 text-fg/80 italic">{attached.text}</p>
            <button type="button" aria-label="Quitar fragmento" onClick={() => setAttached(null)} className="text-muted hover:text-fg">
              <X className="size-3.5" />
            </button>
          </div>
        )}
        <div className="scrollbar-none -mx-1 flex gap-1.5 overflow-x-auto px-1">
          {(attached ? (["explain", "simplify", "example", "apply"] as const) : (["summary", "concepts", "apply"] as const)).map((mode) => (
            <button
              key={mode}
              type="button"
              disabled={busy}
              onClick={() => void send(mode, "", attached)}
              className="h-7 shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2.5 text-[11.5px] text-fg/85 hover:border-accent/40 hover:text-fg disabled:opacity-50"
            >
              {
                {
                  explain: "Explicar",
                  simplify: "Más simple",
                  example: "Ejemplo",
                  apply: "Aplicar al trading",
                  summary: "Resumir capítulo",
                  concepts: "Conceptos clave",
                  ask: "",
                }[mode]
              }
            </button>
          ))}
          {msgs.length > 0 && (
            <button
              type="button"
              onClick={() => setMsgs([])}
              className="ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[11.5px] text-muted hover:text-fg"
              aria-label="Borrar conversación"
            >
              <Eraser className="size-3.5" />
            </button>
          )}
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (input.trim()) void send(attached ? "explain" : "ask", input, attached);
          }}
        >
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (input.trim()) void send(attached ? "explain" : "ask", input, attached);
              }
            }}
            rows={1}
            maxLength={2000}
            placeholder="Pregunta sobre el libro…"
            className="max-h-28 min-h-10 py-2"
            aria-label="Pregunta para el asistente"
          />
          <Button type="submit" variant="primary" size="icon" disabled={busy || !input.trim()} aria-label="Enviar">
            {busy ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
          </Button>
        </form>
      </div>
    </div>
  );
}

function Section({ icon, title, tone, children }: { icon: React.ReactNode; title: string; tone: "accent" | "violet" | "muted"; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h4
        className={cn(
          "flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase [&_svg]:size-3.5",
          tone === "accent" ? "text-accent" : tone === "violet" ? "text-violet" : "text-muted",
        )}
      >
        {icon}
        {title}
      </h4>
      <div className="text-[13px] leading-relaxed whitespace-pre-wrap text-fg/90">{children}</div>
    </section>
  );
}

function Answer({ a, unit, onGoTo, onAsk }: { a: BookAnswer; unit: string; onGoTo: (p: number) => void; onAsk: (q: string) => void }) {
  const fb = a.from_book;
  return (
    <div className="space-y-3.5">
      <Section icon={<BookOpen />} title="Lo que dice el libro" tone="accent">
        {fb.status === "no_text" ? (
          <p className="text-muted">No tengo el texto de este libro, así que no puedo decir qué dice el autor.</p>
        ) : fb.status === "not_found" ? (
          <p className="text-muted">{fb.explanation || "No encontré esto en las páginas consultadas del libro."}</p>
        ) : (
          <>
            {fb.status === "partial" && <p className="mb-1 text-[11.5px] text-orange">Respuesta parcial: las páginas consultadas solo cubren una parte.</p>}
            <p>{fb.explanation}</p>
          </>
        )}
        {!!fb.references.length && fb.status !== "no_text" && (
          <ul className="mt-2.5 space-y-2">
            {fb.references.map((r, i) => (
              <li key={`${r.page}-${i}`} className="rounded-xl border border-white/8 bg-white/[0.03] p-2.5">
                <Button size="sm" variant="glass" onClick={() => onGoTo(r.page)} className="h-7 text-[11px] font-bold tracking-wide text-accent">
                  IR A {unit.toUpperCase()} {r.page}
                </Button>
                {r.quote ? (
                  <p className="mt-1.5 flex gap-1.5 text-[12.5px] text-fg/80 italic">
                    <Quote className="mt-0.5 size-3 shrink-0 text-muted" />«{r.quote}»
                  </p>
                ) : (
                  <p className="mt-1 text-[11px] text-muted">Página donde se trata (sin cita literal verificada).</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {a.assistant_explanation && (
        <Section icon={<Lightbulb />} title="Explicación del asistente" tone="violet">
          {a.assistant_explanation}
        </Section>
      )}
      {a.example && (
        <Section icon={<Info />} title="Ejemplo (del asistente, no del libro)" tone="muted">
          {a.example}
        </Section>
      )}
      {!!a.suggested_questions.length && (
        <div className="flex flex-wrap gap-1.5">
          {a.suggested_questions.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => onAsk(q)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-left text-[11.5px] text-fg/80 hover:border-accent/40"
            >
              <Sparkles className="mr-1 inline size-3 text-accent" />
              {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
