"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { BookOpen, CloudOff, Download, Heart, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { setStatus, toggleFavorite } from "@/lib/books/actions";
import { downloadOriginal } from "@/lib/books/files";
import type { Book, BookStatus } from "@/types/domain";
import { BookCover, CategoryPill, ProgressBar, STATUS_META, StatusPill, pct, unitOf } from "./shared";

export function BookCard({ book, onEdit, onDelete, index = 0 }: { book: Book; onEdit: () => void; onDelete: () => void; index?: number }) {
  const [menu, setMenu] = useState(false);
  const started = book.status !== "pending" || book.furthestPage > 0;
  const cta = book.status === "finished" ? "Releer" : started ? "Continuar Leyendo" : "Comenzar a Leer";
  const ctaShort = book.status === "finished" ? "Releer" : started ? "Continuar" : "Leer";
  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 10) * 0.03, duration: 0.3 }}
      className="glass group relative flex min-w-0 flex-col gap-3 p-3"
      data-testid="book-card"
    >
      <div className="relative">
        <Link href={`/app/books/${book.id}`} aria-label={`Abrir ${book.title}`}>
          <BookCover book={book} className="transition-transform duration-300 group-hover:-translate-y-0.5" />
        </Link>
        <button
          type="button"
          onClick={() => toggleFavorite(book)}
          aria-label={book.favorite ? "Quitar de favoritos" : "Añadir a favoritos"}
          aria-pressed={book.favorite}
          className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-black/45 backdrop-blur-md transition hover:bg-black/65"
        >
          <Heart className={cn("size-4", book.favorite ? "fill-danger text-danger" : "text-snow/80")} />
        </button>
        {!book.storagePath && (
          <span
            title="El archivo solo está en el dispositivo donde lo importaste"
            className="absolute bottom-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-black/55 text-snow/70"
          >
            <CloudOff className="size-3.5" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-1">
        <h3 className="line-clamp-2 font-display text-[13.5px] leading-snug font-semibold text-fg">{book.title}</h3>
        <p className="truncate text-[11.5px] text-muted">{book.author || "Autor sin indicar"}</p>
        <div className="flex flex-wrap gap-1 pt-0.5">
          <CategoryPill category={book.category} />
          <StatusPill status={book.status} />
        </div>
      </div>
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] text-muted tabular-nums">
          <span>{pct(book.progress)}</span>
          <span>
            {unitOf(book)} {book.lastPage} / {book.pageCount}
          </span>
        </div>
        <ProgressBar value={book.progress} />
      </div>
      <div className="flex items-center gap-1.5">
        <Button asChild size="sm" variant={started ? "primary" : "outline"} className="min-w-0 flex-1">
          <Link href={`/app/books/${book.id}`} aria-label={cta}>
            <BookOpen />
            <span className="truncate sm:hidden">{ctaShort}</span>
            <span className="hidden truncate sm:inline">{cta}</span>
          </Link>
        </Button>
        <div className="relative shrink-0">
          <Button size="icon-sm" variant="ghost" aria-label="Más opciones" aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="size-8">
            <MoreHorizontal />
          </Button>
          {menu && (
            <>
              <button type="button" aria-label="Cerrar menú" className="fixed inset-0 z-10 cursor-default" onClick={() => setMenu(false)} />
              <div role="menu" className="glass glass-strong absolute right-0 bottom-9 z-20 w-48 p-1.5 text-[13px]">
                {(Object.keys(STATUS_META) as BookStatus[]).map((s) => (
                  <button
                    key={s}
                    role="menuitemradio"
                    aria-checked={book.status === s}
                    type="button"
                    onClick={() => {
                      setStatus(book, s);
                      setMenu(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/[0.06]",
                      book.status === s && "text-accent",
                    )}
                  >
                    Marcar como {STATUS_META[s].label.toLowerCase()}
                  </button>
                ))}
                <div className="my-1 h-px bg-white/8" />
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => (setMenu(false), onEdit())}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/[0.06]"
                >
                  <Pencil className="size-3.5" /> Editar datos
                </button>
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    void downloadOriginal(book).then((ok) => ok || toast.error("El archivo no está disponible en este dispositivo."));
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/[0.06]"
                >
                  <Download className="size-3.5" /> Descargar original
                </button>
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => (setMenu(false), onDelete())}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-danger hover:bg-danger/10"
                >
                  <Trash2 className="size-3.5" /> Eliminar libro
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </motion.article>
  );
}
