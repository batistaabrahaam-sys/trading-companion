"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import { ArrowLeft, Bold, CaseSensitive, Heading1, Heading2, Italic, List, ListChecks, ListOrdered, Minus, Palette, Quote, Redo2, Strikethrough, Underline, Undo2 } from "lucide-react";
import { toast } from "sonner";
import type { PadContent, PadNode, StationBoard } from "@/types/domain";
import { alive, useAppStore } from "@/lib/store";
import { addDaysKey, dayKey } from "@/lib/time";
import { BOARD_LIMIT, FONTS, PAPERS_PAD, STATION_LIMIT, fontCss, PAD_TITLE, newPad, padLetters, padLines, paperOf, sizeOfBoard } from "@/lib/station/model";
import { cn } from "@/lib/utils";
import { Title, Tip } from "./board-ui";

/** A notepad: only for writing. */
export function PadEditor({ board, back }: { board: StationBoard; back: string }) {
  return createPortal(<Pad board={board} back={back} />, document.body);
}

function Pad({ board, back }: { board: StationBoard; back: string }) {
  const { id } = board;
  const pad = board.pad ?? newPad();
  const root = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** the text this editor saved or loaded last: another one in the store comes from another device */
  const known = useRef<PadNode | null>(pad.text);
  const editorRef = useRef<Editor | null>(null);
  const full = useRef(false);
  const [panel, setPanel] = useState<"paper" | "font" | null>(null);

  const save = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    const ed = editorRef.current;
    const s = useAppStore.getState();
    const cur = s.stationBoards[id];
    if (!ed || !cur) return;
    const text = ed.getJSON() as PadNode;
    const size = JSON.stringify(text).length;
    const others = alive(s.stationBoards).reduce((a, b) => (b.id === id ? a : a + sizeOfBoard(b)), 0);
    if (size > BOARD_LIMIT || size + others > STATION_LIMIT) {
      if (!full.current) toast.error("No queda espacio", { description: "Lo último que escribiste no se ha guardado. Sigue en un bloc nuevo o elimina algo de Station.", duration: 10_000 });
      full.current = true;
      return;
    }
    full.current = false;
    const old = cur.pad ?? newPad();
    const day = dayKey(new Date(), s.settings.timezone);
    // the points look at two weeks; an event can last three months
    const from = addDaysKey(day, -100);
    const days: PadContent["days"] = Object.fromEntries(Object.entries(old.days).filter(([d]) => d >= from));
    days[day] = [days[day]?.[0] ?? padLetters(old.text), padLetters(text)];
    known.current = text;
    s.update("stationBoards", id, { pad: { ...old, text, days } });
  }, [id]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2] }, link: { openOnClick: false, autolink: true, defaultProtocol: "https", protocols: ["https", "http", "mailto"], HTMLAttributes: { rel: "noopener noreferrer", target: "_blank" } } }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: "Empieza a escribir" }),
    ],
    content: pad.text,
    editorProps: { attributes: { class: "tc-pad outline-none", "aria-label": "Texto del bloc", spellcheck: "true" } },
    onUpdate: () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(save, 700);
    },
  });

  useEffect(() => {
    editorRef.current = editor;
    // an empty notepad is opened to write in it; one with text, to read it
    if (editor && !padLetters(known.current)) editor.commands.focus("end");
  }, [editor]);

  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", save);
    const unsub = useAppStore.subscribe((s) => {
      const remote = s.stationBoards[id]?.pad?.text;
      if (!remote || remote === known.current || timer.current) return;
      known.current = remote;
      editorRef.current?.commands.setContent(remote, { emitUpdate: false });
    });
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", save);
      unsub();
      save();
      // left without a name: its first line is a good one
      const b = useAppStore.getState().stationBoards[id];
      const first = b?.title === PAD_TITLE && !b.deletedAt ? padLines(b.pad?.text).find((l) => l.text.trim())?.text.trim() : "";
      if (first) useAppStore.getState().update("stationBoards", id, { title: first.length > 48 ? `${first.slice(0, 47).trimEnd()}…` : first });
    };
  }, [id, save]);

  // the keyboard of a phone covers the page: use only the part that is in sight
  useEffect(() => {
    const v = window.visualViewport;
    const el = root.current;
    if (!v || !el) return;
    const fit = () => {
      el.style.height = `${v.height}px`;
      el.style.top = `${v.offsetTop}px`;
    };
    fit();
    v.addEventListener("resize", fit);
    v.addEventListener("scroll", fit);
    return () => {
      v.removeEventListener("resize", fit);
      v.removeEventListener("scroll", fit);
    };
  }, []);

  const style = (p: Partial<Pick<PadContent, "paper" | "font">>) => {
    save();
    const cur = useAppStore.getState().stationBoards[id]?.pad ?? newPad();
    useAppStore.getState().update("stationBoards", id, { pad: { ...cur, ...p } });
  };
  const paper = paperOf(pad.paper);

  return (
    <div ref={root} data-testid="pad" className="fixed inset-x-0 top-0 z-[55] flex h-dvh flex-col overflow-hidden" style={{ background: `color-mix(in srgb, ${paper.paper} 90%, ${pad.paper === "night" ? "#000" : "#5b6478"})` }}>
      <div className="z-10 shrink-0 space-y-2 px-3 pt-[max(0.75rem,var(--safe-top))] pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="glass glass-strong flex h-12 min-w-0 items-center gap-1 !rounded-2xl px-1.5">
            <Link href={back} aria-label="Volver" onClick={save} className="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-white/5 hover:text-fg">
              <ArrowLeft className="size-[18px]" />
            </Link>
            <Title key={board.title} title={board.title} label="Nombre del bloc" onSave={(title) => useAppStore.getState().update("stationBoards", id, { title })} />
          </div>
          <div className="glass glass-strong flex h-12 shrink-0 items-center !rounded-2xl px-1.5">
            <Tip label="Tipografía" on={panel === "font"} onClick={() => setPanel(panel === "font" ? null : "font")}>
              <CaseSensitive />
            </Tip>
            <Tip label="Papel" on={panel === "paper"} onClick={() => setPanel(panel === "paper" ? null : "paper")}>
              <Palette />
            </Tip>
          </div>
        </div>
        {editor && <Toolbar editor={editor} />}
        {panel && (
          <div className="glass glass-strong mx-auto w-fit max-w-full !rounded-2xl">
            <div className="scrollbar-none flex gap-1 overflow-x-auto p-1.5">
              {panel === "font"
                ? FONTS.map((f) => (
                    <button key={f.id} type="button" aria-pressed={pad.font === f.id} onClick={() => style({ font: f.id })} style={{ fontFamily: fontCss(f.id) }} className={cn("h-9 shrink-0 rounded-xl px-3 text-[15px]", pad.font === f.id ? "bg-accent/20 text-accent" : "text-fg/85 hover:bg-white/5")}>
                      {f.label}
                    </button>
                  ))
                : PAPERS_PAD.map((p) => (
                    <button key={p.id} type="button" aria-pressed={pad.paper === p.id} onClick={() => style({ paper: p.id })} className={cn("flex h-9 shrink-0 items-center gap-2 rounded-xl px-3 text-[13px]", pad.paper === p.id ? "bg-accent/20 text-accent" : "text-fg/85 hover:bg-white/5")}>
                      <span className="size-4 rounded border border-white/30" style={{ background: p.paper }} /> {p.label}
                    </button>
                  ))}
            </div>
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div
          data-lined={pad.paper === "lined" || undefined}
          className="tc-pad-sheet mx-auto flex min-h-full max-w-[46rem] cursor-text flex-col rounded-2xl px-6 pt-8 pb-24 shadow-[0_18px_50px_-20px_rgb(0_0_0/0.45)] sm:px-14 sm:pt-12"
          style={{ background: paper.paper, color: paper.ink, fontFamily: fontCss(pad.font), colorScheme: pad.paper === "night" ? "dark" : "light", "--pad-line": paper.line } as React.CSSProperties}
          onClick={(e) => e.target === e.currentTarget && editor?.commands.focus("end")}
        >
          <EditorContent editor={editor} />
        </div>
      </div>
      {editor && <Count editor={editor} ink={paper.ink} />}
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      quote: e.isActive("blockquote"),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();
  const gap = <span className="mx-1 h-6 w-px shrink-0 bg-white/10" />;
  return (
    <div role="toolbar" aria-label="Formato" className="glass glass-strong mx-auto w-fit max-w-full !rounded-2xl">
      <div className="scrollbar-none flex items-center gap-0.5 overflow-x-auto p-1.5">
        <Tip label="Título" on={on.h1} onClick={() => run().toggleHeading({ level: 1 }).run()}>
          <Heading1 />
        </Tip>
        <Tip label="Subtítulo" on={on.h2} onClick={() => run().toggleHeading({ level: 2 }).run()}>
          <Heading2 />
        </Tip>
        <Tip label="Negrita" on={on.bold} onClick={() => run().toggleBold().run()}>
          <Bold />
        </Tip>
        <Tip label="Cursiva" on={on.italic} onClick={() => run().toggleItalic().run()}>
          <Italic />
        </Tip>
        <Tip label="Lista de tareas" on={on.task} onClick={() => run().toggleTaskList().run()}>
          <ListChecks />
        </Tip>
        <Tip label="Lista" on={on.bullet} onClick={() => run().toggleBulletList().run()}>
          <List />
        </Tip>
        {gap}
        <Tip label="Deshacer" disabled={!on.undo} onClick={() => run().undo().run()}>
          <Undo2 />
        </Tip>
        <Tip label="Rehacer" disabled={!on.redo} onClick={() => run().redo().run()}>
          <Redo2 />
        </Tip>
        {gap}
        <Tip label="Lista numerada" on={on.ordered} onClick={() => run().toggleOrderedList().run()}>
          <ListOrdered />
        </Tip>
        <Tip label="Subrayado" on={on.underline} onClick={() => run().toggleUnderline().run()}>
          <Underline />
        </Tip>
        <Tip label="Tachado" on={on.strike} onClick={() => run().toggleStrike().run()}>
          <Strikethrough />
        </Tip>
        <Tip label="Cita" on={on.quote} onClick={() => run().toggleBlockquote().run()}>
          <Quote />
        </Tip>
        <Tip label="Línea divisoria" onClick={() => run().setHorizontalRule().run()}>
          <Minus />
        </Tip>
      </div>
    </div>
  );
}

function Count({ editor, ink }: { editor: Editor; ink: string }) {
  const words = useEditorState({ editor, selector: ({ editor: e }) => (e.state.doc.textBetween(0, e.state.doc.content.size, " ").match(/\S+/g) ?? []).length });
  return (
    <span className="pointer-events-none absolute right-5 bottom-[max(1.25rem,env(safe-area-inset-bottom))] text-[11px] tabular-nums opacity-55" style={{ color: ink }}>
      {words === 1 ? "1 palabra" : `${words.toLocaleString("es")} palabras`}
    </span>
  );
}
