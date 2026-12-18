"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { imageToCover } from "@/lib/books/import";
import { CATEGORIES, CATEGORY_LABEL } from "@/lib/books/text";
import type { DraftFields } from "@/lib/books/actions";
import { BookCover } from "./shared";

/** Editable book data: cover, title, author, category, description. */
export function BookFields({
  value,
  onChange,
  originalCover,
  compact,
  idPrefix,
}: {
  value: DraftFields;
  onChange: (v: DraftFields) => void;
  /** cover read from the file, to undo a custom one */
  originalCover?: string | null;
  compact?: boolean;
  idPrefix: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof DraftFields>(k: K, v: DraftFields[K]) => onChange({ ...value, [k]: v });

  const pickCover = async (f: File | undefined) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("La portada debe ser una imagen (JPG, PNG o WebP).");
    if (f.size > 15 * 1024 * 1024) return toast.error("La imagen es demasiado grande (máx. 15 MB).");
    setBusy(true);
    try {
      set("coverDataUrl", await imageToCover(f));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-[84px_minmax(0,1fr)] gap-3.5 sm:grid-cols-[104px_minmax(0,1fr)]">
      <div className="space-y-1.5">
        <BookCover book={{ title: value.title || "Sin título", author: value.author, coverDataUrl: value.coverDataUrl }} />
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => (void pickCover(e.target.files?.[0]), (e.target.value = ""))} />
        <Button size="sm" variant="ghost" className="h-7 w-full px-1 text-[11px]" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} Portada
        </Button>
        {originalCover !== undefined && value.coverDataUrl !== originalCover && (
          <Button size="sm" variant="ghost" className="h-7 w-full px-1 text-[11px]" onClick={() => set("coverDataUrl", originalCover)}>
            <RotateCcw /> Original
          </Button>
        )}
      </div>
      <div className="min-w-0 space-y-2.5">
        <Field label="Título">
          <Input
            id={`${idPrefix}-title`}
            value={value.title}
            maxLength={300}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Título del libro"
            required
          />
        </Field>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <Field label="Autor">
            <Input id={`${idPrefix}-author`} value={value.author} maxLength={200} onChange={(e) => set("author", e.target.value)} placeholder="Opcional" />
          </Field>
          <Field label="Categoría">
            <Select id={`${idPrefix}-category`} value={value.category} onChange={(e) => set("category", e.target.value as DraftFields["category"])}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_LABEL[c]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {!compact && (
          <Field label="Descripción">
            <Textarea
              value={value.description}
              maxLength={2000}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Opcional: de qué trata, por qué lo lees…"
              className="min-h-16"
            />
          </Field>
        )}
      </div>
    </div>
  );
}
