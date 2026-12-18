"use client";

import { BookCheck, BookOpen, Clock4 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL } from "@/lib/books/text";
import type { Book, BookCategory, BookNoteKind, BookStatus } from "@/types/domain";

export const STATUS_META: Record<BookStatus, { label: string; icon: typeof BookOpen; cls: string }> = {
  pending: { label: "Pendiente", icon: Clock4, cls: "text-muted border-white/10 bg-white/[0.04]" },
  reading: { label: "Leyendo", icon: BookOpen, cls: "text-accent border-accent/25 bg-accent/10" },
  finished: { label: "Terminado", icon: BookCheck, cls: "text-emerald border-emerald/25 bg-emerald/10" },
};

export const CATEGORY_TONE: Record<BookCategory, string> = {
  psicologia: "text-violet border-violet/25 bg-violet/10",
  estrategia: "text-cyan border-cyan/25 bg-cyan/10",
  finanzas: "text-emerald border-emerald/25 bg-emerald/10",
  desarrollo: "text-orange border-orange/25 bg-orange/10",
  otros: "text-muted border-white/10 bg-white/[0.04]",
};

export const NOTE_KIND_LABEL: Record<BookNoteKind, string> = {
  note: "Nota",
  idea: "Idea",
  concept: "Concepto",
  quote: "Fragmento",
  reflection: "Reflexión",
};

export function CategoryPill({ category, className }: { category: BookCategory; className?: string }) {
  return (
    <span
      className={cn("inline-flex h-5 items-center rounded-full border px-2 text-[10.5px] font-medium whitespace-nowrap", CATEGORY_TONE[category], className)}
    >
      {CATEGORY_LABEL[category]}
    </span>
  );
}

export function StatusPill({ status, className }: { status: BookStatus; className?: string }) {
  const m = STATUS_META[status];
  const Icon = m.icon;
  return (
    <span className={cn("inline-flex h-5 items-center gap-1 rounded-full border px-2 text-[10.5px] font-medium whitespace-nowrap", m.cls, className)}>
      <Icon className="size-3" />
      {m.label}
    </span>
  );
}

const hue = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

/** The book's cover, or a plain generated one with its title when the file has none. */
export function BookCover({ book, className }: { book: Pick<Book, "title" | "author" | "coverDataUrl">; className?: string }) {
  if (book.coverDataUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={book.coverDataUrl}
        alt={`Portada de ${book.title}`}
        className={cn("aspect-[2/3] w-full rounded-lg object-cover shadow-lg shadow-black/40", className)}
      />
    );
  }
  const h = hue(book.title);
  return (
    <div
      role="img"
      aria-label={`Portada de ${book.title}`}
      className={cn(
        "relative flex aspect-[2/3] w-full flex-col justify-between overflow-hidden rounded-lg border border-white/10 p-2.5 shadow-lg shadow-black/40",
        className,
      )}
      style={{ background: `linear-gradient(150deg, hsl(${h} 45% 28%), hsl(${(h + 40) % 360} 40% 12%))` }}
    >
      <BookOpen className="size-4 text-white/60" />
      <div>
        <p className="line-clamp-4 font-display text-[12px] leading-tight font-semibold text-white">{book.title}</p>
        {book.author && <p className="mt-1 line-clamp-1 text-[10px] text-white/60">{book.author}</p>}
      </div>
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div
      className={cn("h-1.5 overflow-hidden rounded-full bg-white/[0.07]", className)}
      role="progressbar"
      aria-valuenow={Math.round(value * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full bg-accent shadow-[0_0_10px_rgb(var(--accent)/0.6)] transition-[width] duration-500"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
    </div>
  );
}

export const pct = (v: number) => `${Math.round(v * 100)}%`;
export const unitOf = (b: Pick<Book, "format">) => (b.format === "pdf" ? "Pág" : "Sección");
