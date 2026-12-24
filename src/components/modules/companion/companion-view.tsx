"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BrainCircuit, Loader2, Send, Trash2, Zap, AlertTriangle } from "lucide-react";
import { useChat } from "@/lib/ai/chat";
import { useHydrated, useShowTrading } from "@/lib/store/hooks";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { PageSkeleton } from "@/components/ui/panel";
import { cn } from "@/lib/utils";

const SUGGESTIONS = [
  "¿Qué tareas me quedan hoy y cuál priorizo?",
  "Recuérdame mis reglas favoritas de riesgo",
  "Crea un checklist pre-sesión para Nueva York",
  "Organiza mis notas con etiquetas",
  "Resume mi jornada y guárdala en el recap",
];

const SUGGESTIONS_NO_TRADING = [SUGGESTIONS[0], "Crea una rutina de mañana con tres tareas", "Organiza mis notas con etiquetas", "Resume mi día"];

export function CompanionView() {
  const trading = useShowTrading();
  const hydrated = useHydrated();
  const messages = useChat((s) => s.messages);
  const pending = useChat((s) => s.pending);
  const send = useChat((s) => s.send);
  const clear = useChat((s) => s.clear);
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, pending]);

  if (!hydrated) return <PageSkeleton />;

  const submit = (v: string) => {
    if (!v.trim()) return;
    void send(v);
    setText("");
  };

  return (
    <div className="flex h-[calc(100dvh-11rem)] flex-col lg:h-[calc(100dvh-3rem)]">
      <PageHeader
        eyebrow="AI Companion"
        title="Tu copiloto de rutina"
        description={trading ? "Consulta tus tareas, reglas y notas; crea checklists y resume tu jornada. No da señales de trading." : "Consulta tus tareas y notas, crea listas y resume tu día."}
        actions={
          messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={clear}>
              <Trash2 /> Limpiar
            </Button>
          )
        }
        className="mb-4"
      />
      <div className="glass flex min-h-0 flex-1 flex-col overflow-hidden !p-0">
        <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto p-4 sm:p-6" aria-live="polite">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center gap-5 py-8 text-center">
              <div className="relative">
                <div className="absolute inset-0 rounded-full bg-accent/30 blur-2xl" />
                <div className="glow-ring relative grid size-20 place-items-center rounded-full bg-white/[0.04]">
                  <BrainCircuit className="size-10 text-accent" />
                </div>
              </div>
              <div>
                <p className="font-display text-lg font-semibold">¿En qué te ayudo hoy?</p>
                <p className="mt-1 text-sm text-muted">Trabajo sólo con los datos que has guardado.</p>
              </div>
              <div className="flex max-w-2xl flex-wrap justify-center gap-2">
                {(trading ? SUGGESTIONS : SUGGESTIONS_NO_TRADING).map((s) => (
                  <button key={s} onClick={() => submit(s)} className="glass !rounded-full px-3.5 py-2 text-xs text-fg/85 hover:border-accent/40 hover:text-fg">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-3", m.role === "user" && "justify-end")}>
                {m.role === "assistant" && (
                  <div className={cn("mt-0.5 grid size-8 shrink-0 place-items-center rounded-full border", m.error ? "border-danger/30 text-danger" : "border-accent/30 text-accent")}>
                    {m.error ? <AlertTriangle className="size-4" /> : <BrainCircuit className="size-4" />}
                  </div>
                )}
                <div
                  className={cn(
                    "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[70%]",
                    m.role === "user" ? "rounded-br-md border border-white/10 bg-white/[0.07]" : "rounded-tl-md border border-accent/20 bg-accent/[0.05]",
                    m.error && "border-danger/25 bg-danger/[0.07] text-danger",
                  )}
                >
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.actions && m.actions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/8 pt-2">
                      {m.actions.map((a, i) => (
                        <span key={i} className="inline-flex items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 text-[11px] text-accent">
                          <Zap className="size-3" /> {a}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {pending && (
            <div className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="size-4 animate-spin text-accent" /> Consultando tus datos…
            </div>
          )}
          <div ref={endRef} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
          className="flex items-end gap-2 border-t border-white/6 p-3 sm:p-4"
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit(text);
              }
            }}
            rows={1}
            placeholder="Escribe un mensaje…"
            aria-label="Mensaje"
            className="glass-inset max-h-36 min-h-11 flex-1 resize-none rounded-2xl px-4 py-3 text-sm outline-none placeholder:text-muted/70 focus:border-accent/50"
          />
          <Button type="submit" variant="primary" size="lg" disabled={!text.trim() || pending} className="h-11 rounded-2xl" aria-label="Enviar">
            <Send />
            <span className="hidden sm:inline">Enviar</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
