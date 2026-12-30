"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, Loader2, ShieldCheck, UploadCloud, X } from "lucide-react";
import { allow } from "@/lib/iglu/membership";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ACCEPT, analyzeFile, ImportError, MAX_FILE_BYTES, validateFile, type ImportDraft } from "@/lib/books/import";
import { addBook, findByHash, type DraftFields } from "@/lib/books/actions";
import { BookFields } from "./book-fields";

type Item =
  | { key: string; file: File; phase: "queued" | "analyzing"; progress: number }
  | { key: string; file: File; phase: "error"; error: string }
  | ReadyItem;
type ReadyItem = { key: string; file: File; phase: "ready" | "saving"; draft: ImportDraft; fields: DraftFields };

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;

export function ImportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const patch = (key: string, next: Item | ((i: Item) => Item)) =>
    setItems((list) => list.map((i) => (i.key === key ? (typeof next === "function" ? next(i) : next) : i)));

  const addFiles = (files: FileList | File[]) => {
    const list = [...files];
    const fresh: Item[] = [];
    for (const file of list) {
      const key = `${file.name}:${file.size}:${file.lastModified}`;
      if (items.some((i) => i.key === key) || fresh.some((i) => i.key === key)) continue;
      try {
        validateFile(file);
        fresh.push({ key, file, phase: "queued", progress: 0 });
      } catch (e) {
        fresh.push({ key, file, phase: "error", error: (e as Error).message });
      }
    }
    setItems((cur) => [...cur, ...fresh]);
    // analyze one at a time: big PDFs are heavy
    for (const it of fresh) {
      if (it.phase !== "queued") continue;
      queue.current = queue.current.then(async () => {
        patch(it.key, { ...it, phase: "analyzing", progress: 0 });
        try {
          const draft = await analyzeFile(it.file, (r) => patch(it.key, (cur) => (cur.phase === "analyzing" ? { ...cur, progress: r } : cur)));
          const dup = findByHash(draft.hash);
          if (dup) throw new ImportError(`Este archivo ya está en tu biblioteca: «${dup.title}».`);
          patch(it.key, {
            key: it.key,
            file: it.file,
            phase: "ready",
            draft,
            fields: { title: draft.title, author: draft.author, category: draft.category, description: draft.description, coverDataUrl: draft.coverDataUrl },
          });
        } catch (e) {
          patch(it.key, { key: it.key, file: it.file, phase: "error", error: e instanceof ImportError ? e.message : "No se pudo procesar el archivo." });
          if (!(e instanceof ImportError)) console.error(e);
        }
      });
    }
  };

  const ready = items.filter((i): i is ReadyItem => i.phase === "ready");
  const busy = items.some((i) => i.phase === "analyzing" || i.phase === "queued" || i.phase === "saving");

  const save = async () => {
    let ok = 0;
    for (const it of ready) {
      if (!it.fields.title.trim()) {
        toast.error("Cada libro necesita un título.");
        return;
      }
    }
    if (!allow("books", ready.length)) return;
    for (const it of ready) {
      patch(it.key, { ...it, phase: "saving" });
      try {
        if (findByHash(it.draft.hash)) throw new ImportError("Ya está en tu biblioteca.");
        await addBook(it.draft, it.fields);
        ok++;
        setItems((list) => list.filter((x) => x.key !== it.key));
      } catch (e) {
        const quota = (e as { name?: string })?.name === "QuotaExceededError";
        patch(it.key, {
          key: it.key,
          file: it.file,
          phase: "error",
          error: quota
            ? "No queda espacio en este dispositivo para guardar el archivo."
            : e instanceof ImportError
              ? e.message
              : "No se pudo guardar el libro.",
        });
      }
    }
    if (ok) {
      toast.success(ok === 1 ? "Libro añadido a tu biblioteca" : `${ok} libros añadidos a tu biblioteca`);
      if (ok === items.length) onOpenChange(false);
    }
  };

  const close = (v: boolean) => {
    if (!v && busy) return;
    if (!v) setItems([]);
    onOpenChange(v);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent title="Agregar libro" description="PDF o EPUB desde tu dispositivo. Se lee y se procesa aquí, en tu navegador." className="max-w-2xl">
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => input.current?.click()}
            onDragOver={(e) => (e.preventDefault(), setDrag(true))}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
            }}
            className={cn(
              "glass-inset flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition-colors",
              drag ? "border-accent/60 bg-accent/[0.06]" : "border-white/10 hover:border-accent/40",
            )}
          >
            <UploadCloud className="size-7 text-accent" />
            <span className="text-sm font-medium text-fg">Selecciona o arrastra tus archivos</span>
            <span className="text-xs text-muted">PDF o EPUB · hasta {MAX_FILE_BYTES / 1024 / 1024} MB cada uno · puedes elegir varios</span>
          </button>
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            multiple
            className="hidden"
            data-testid="book-file-input"
            onChange={(e) => {
              if (e.target.files?.length) addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <p className="flex items-start gap-2 text-[11.5px] leading-relaxed text-muted">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-emerald" />
            Sube solo libros que tienes derecho a usar. El archivo se guarda en este dispositivo y, si tienes sesión iniciada, en tu espacio privado de la
            cuenta para leerlo en tus otros dispositivos.
          </p>

          {items.length > 0 && (
            <ul className="space-y-3">
              {items.map((it) => (
                <li key={it.key} className="glass-inset rounded-2xl p-3" data-testid="import-item">
                  <div className="mb-2 flex items-center gap-2 text-xs">
                    <FileText className="size-3.5 shrink-0 text-muted" />
                    <span className="min-w-0 flex-1 truncate text-fg/90">{it.file.name}</span>
                    <span className="shrink-0 text-muted tabular-nums">{mb(it.file.size)}</span>
                    {(it.phase === "error" || it.phase === "ready") && (
                      <button
                        type="button"
                        aria-label={`Quitar ${it.file.name}`}
                        onClick={() => setItems((l) => l.filter((x) => x.key !== it.key))}
                        className="grid size-6 place-items-center rounded-md text-muted hover:bg-white/5 hover:text-fg"
                      >
                        <X className="size-3.5" />
                      </button>
                    )}
                  </div>
                  {(it.phase === "queued" || it.phase === "analyzing") && (
                    <div className="space-y-1.5" role="status">
                      <p className="flex items-center gap-2 text-xs text-muted">
                        <Loader2 className="size-3.5 animate-spin" />
                        {it.phase === "queued" ? "En cola…" : `Leyendo el libro… ${Math.round(it.progress * 100)}%`}
                      </p>
                      <div className="h-1 overflow-hidden rounded-full bg-white/[0.07]">
                        <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(it.progress * 100)}%` }} />
                      </div>
                    </div>
                  )}
                  {it.phase === "error" && (
                    <p role="alert" className="flex items-start gap-2 text-xs text-danger">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {it.error}
                    </p>
                  )}
                  {(it.phase === "ready" || it.phase === "saving") && (
                    <div className="space-y-2.5">
                      <BookFields
                        idPrefix={`imp-${it.draft.key}`}
                        value={it.fields}
                        originalCover={it.draft.coverDataUrl}
                        onChange={(fields) => patch(it.key, (cur) => (cur.phase === "ready" ? { ...cur, fields } : cur))}
                      />
                      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
                        <span className="inline-flex items-center gap-1 text-emerald">
                          <CheckCircle2 className="size-3" /> {it.draft.format.toUpperCase()} válido
                        </span>
                        <span>
                          {it.draft.pageCount} {it.draft.format === "pdf" ? "páginas" : "secciones"}
                        </span>
                        <span>{it.draft.toc.length ? `Índice: ${it.draft.toc.length} entradas` : "Sin índice detectado"}</span>
                        <span>{it.draft.hasText ? "Texto disponible para la IA" : "Sin texto para la IA"}</span>
                      </p>
                      {it.draft.warnings.map((w) => (
                        <p key={w} className="flex items-start gap-2 text-[11.5px] text-orange">
                          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" /> {w}
                        </p>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end gap-2 border-t border-white/6 pt-3">
            <Button variant="ghost" onClick={() => close(false)} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={!ready.length || busy}>
              {items.some((i) => i.phase === "saving") && <Loader2 className="animate-spin" />}
              {ready.length > 1 ? `Agregar ${ready.length} libros` : "Agregar a mi biblioteca"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
