"use client";

import Link from "next/link";
import { useState } from "react";
import { BrainCircuit, Send, Loader2 } from "lucide-react";
import { useChat } from "@/lib/ai/chat";
import { WidgetFrame } from "../widget-frame";
import { cn } from "@/lib/utils";

export function CompanionWidget() {
  const messages = useChat((s) => s.messages);
  const pending = useChat((s) => s.pending);
  const send = useChat((s) => s.send);
  const [text, setText] = useState("");
  const last = messages.slice(-2);

  return (
    <WidgetFrame title="AI Companion" icon={<BrainCircuit />} href="/app/companion" className="relative overflow-hidden">
      <div className="pointer-events-none absolute -top-16 left-1/2 size-48 -translate-x-1/2 rounded-full bg-accent/15 blur-3xl" />
      <div className="flex flex-1 flex-col gap-2">
        {last.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
            <div className="glow-ring grid size-14 place-items-center rounded-full bg-white/[0.04]">
              <BrainCircuit className="size-7 text-accent" />
            </div>
            <p className="text-xs text-muted">Pregunta por tus tareas, reglas o tu jornada.</p>
          </div>
        ) : (
          last.map((m) => (
            <div
              key={m.id}
              className={cn(
                "max-w-[92%] rounded-2xl px-3 py-2 text-[12.5px] leading-relaxed",
                m.role === "user" ? "self-end border border-white/8 bg-white/[0.06]" : "self-start border border-accent/25 bg-accent/[0.06]",
                m.error && "border-danger/30 bg-danger/10 text-danger",
              )}
            >
              <p className="line-clamp-4 whitespace-pre-wrap">{m.content}</p>
            </div>
          ))
        )}
        {pending && (
          <span className="flex items-center gap-2 self-start text-xs text-muted">
            <Loader2 className="size-3.5 animate-spin" /> Pensando…
          </span>
        )}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
          setText("");
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="¿En qué me enfoco esta tarde?" aria-label="Mensaje para la IA" className="glass-inset h-9 min-w-0 flex-1 rounded-full px-4 text-[13px] outline-none placeholder:text-muted/70 focus:border-accent/50" />
        <button type="submit" disabled={!text.trim() || pending} className="flex h-9 items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-black shadow-[0_0_18px_rgb(var(--accent)/0.5)] disabled:opacity-40">
          <Send className="size-3.5" /> Enviar
        </button>
      </form>
      <Link href="/app/companion" className="mt-2 text-center text-[11px] text-muted hover:text-accent">
        Abrir conversación completa
      </Link>
    </WidgetFrame>
  );
}
