"use client";

import { useState } from "react";
import { StickyNote, Send } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection } from "@/lib/store/hooks";
import { WidgetFrame } from "../widget-frame";
import { parseTags } from "@/lib/text";
import { toast } from "sonner";

export function NotesWidget() {
  const notes = useCollection("notes");
  const create = useAppStore((s) => s.create);
  const [text, setText] = useState("");
  const recent = notes.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);

  const save = () => {
    if (!text.trim()) return;
    const { content, tags } = parseTags(text);
    create("notes", { content, tags });
    setText("");
    toast.success("Nota guardada");
  };

  return (
    <WidgetFrame title="Notas rápidas" icon={<StickyNote />} href="/app/notes" subtitle="Usa #etiquetas">
      <div className="relative">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          }}
          rows={3}
          placeholder="Captura una idea… #psicología"
          aria-label="Nota rápida"
          className="glass-inset w-full resize-none rounded-xl px-3 py-2.5 pr-11 text-[13px] leading-relaxed outline-none placeholder:text-muted/70 focus:border-accent/50"
        />
        <button onClick={save} disabled={!text.trim()} aria-label="Guardar nota" className="absolute right-2 bottom-2.5 grid size-7 place-items-center rounded-lg bg-accent/15 text-accent hover:bg-accent/25 disabled:opacity-40">
          <Send className="size-3.5" />
        </button>
      </div>
      <ul className="mt-3 space-y-1.5">
        {recent.length === 0 ? (
          <li className="py-2 text-center text-xs text-muted">Aún no hay notas.</li>
        ) : (
          recent.map((n) => (
            <li key={n.id} className="rounded-lg border-l-2 border-accent/40 bg-white/[0.025] px-3 py-1.5">
              <p className="line-clamp-1 text-xs text-fg/85">{n.content}</p>
              {n.tags.length > 0 && <p className="mt-0.5 truncate text-[10px] text-accent/80">{n.tags.map((t) => `#${t}`).join(" ")}</p>}
            </li>
          ))
        )}
      </ul>
    </WidgetFrame>
  );
}
