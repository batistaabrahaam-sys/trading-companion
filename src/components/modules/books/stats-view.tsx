"use client";

import Link from "next/link";
import { BarChart3, BookCheck, BookOpen, Clock4, FileText } from "lucide-react";
import { GlassPanel, PanelHeader, EmptyState } from "@/components/ui/panel";
import { fmtDuration } from "@/lib/books/text";
import type { Book } from "@/types/domain";
import { BookCover, ProgressBar, StatusPill, pct } from "./shared";

/**
 * Minimal reading statistics. Pages read = furthest page reached in each PDF.
 * Reading time = active time measured by the reader in this app (tab visible
 * and recent activity), so it is only what the app could actually observe.
 */
export function StatsView({ books }: { books: Book[] }) {
  if (!books.length) {
    return (
      <GlassPanel>
        <EmptyState icon={<BarChart3 />} title="Sin estadísticas todavía" description="Agrega un libro y empieza a leer para ver tu progreso." />
      </GlassPanel>
    );
  }
  const finished = books.filter((b) => b.status === "finished").length;
  const reading = books.filter((b) => b.status === "reading").length;
  const pages = books.filter((b) => b.format === "pdf").reduce((a, b) => a + (b.status === "finished" ? b.pageCount : b.furthestPage), 0);
  const seconds = books.reduce((a, b) => a + b.readingSeconds, 0);
  const list = [...books].sort((a, b) => b.progress - a.progress || b.readingSeconds - a.readingSeconds);

  const tiles = [
    { label: "Terminados", value: String(finished), icon: BookCheck, cls: "text-emerald bg-emerald/12" },
    { label: "En progreso", value: String(reading), icon: BookOpen, cls: "text-accent bg-accent/12" },
    { label: "Páginas leídas", value: pages.toLocaleString("es"), icon: FileText, cls: "text-cyan bg-cyan/12", hint: "Página más avanzada de cada PDF" },
    { label: "Tiempo de lectura", value: fmtDuration(seconds), icon: Clock4, cls: "text-violet bg-violet/12", hint: "Tiempo activo medido en el lector" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <GlassPanel key={t.label} className="flex items-center gap-3 p-3.5" title={t.hint}>
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${t.cls}`}>
              <t.icon className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[11px] text-muted">{t.label}</p>
              <p className="font-display text-xl font-semibold tabular-nums">{t.value}</p>
            </div>
          </GlassPanel>
        ))}
      </div>
      <GlassPanel>
        <PanelHeader title="Progreso por libro" icon={<BarChart3 />} />
        <ul className="divide-y divide-white/6">
          {list.map((b) => (
            <li key={b.id}>
              <Link href={`/app/books/${b.id}`} className="flex items-center gap-3 py-2.5 transition hover:opacity-90">
                <div className="w-9 shrink-0">
                  <BookCover book={b} className="rounded" />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <p className="min-w-0 flex-1 truncate text-[13px] font-medium">{b.title}</p>
                    <StatusPill status={b.status} className="hidden sm:inline-flex" />
                    <span className="w-10 shrink-0 text-right text-[12px] font-semibold tabular-nums">{pct(b.progress)}</span>
                  </div>
                  <ProgressBar value={b.progress} />
                  <p className="text-[11px] text-muted tabular-nums">
                    {b.format === "pdf" ? `Pág. ${b.lastPage} de ${b.pageCount}` : `Sección ${b.lastPage} de ${b.pageCount}`} · {fmtDuration(b.readingSeconds)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </GlassPanel>
    </div>
  );
}
