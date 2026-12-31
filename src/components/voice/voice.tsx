"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, CircleAlert, Mic, Send, Undo2, X } from "lucide-react";
import { create } from "zustand";
import { MicError, record, type Recording } from "@/lib/voice/recorder";
import { runAll, type Outcome } from "@/lib/voice/run";
import type { VoiceResponse } from "@/lib/voice/actions";
import { useAppStore } from "@/lib/store";
import { dayKey, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";

type Phase = "closed" | "opening" | "listening" | "thinking" | "done" | "error";
interface Voice {
  phase: Phase;
  error: string;
  said: string;
  left: number;
  results: (Outcome & { undone?: boolean })[];
}
const useVoice = create<Voice>(() => ({ phase: "closed", error: "", said: "", left: 0, results: [] }));
/** a new order, or closing, makes the answer of the one before not count */
let turn = 0;
let rec: Recording | null = null;
const level = { now: 0 };

const EXAMPLES = ["“Agrega estudiar inglés mañana a las 6”", "“Hoy cerré en take profit, gané 120”", "“Press de banca, 4 series de 8 con 60 kilos”", "“Llévame al calendario”"];

function close() {
  turn++;
  rec?.cancel();
  rec = null;
  useVoice.setState({ phase: "closed" });
}

/** Has to start from a tap: that is when the phone lets the microphone open. */
async function listen(go: (href: string) => void) {
  const mine = ++turn;
  rec?.cancel();
  rec = null;
  level.now = 0;
  const on = (v: Partial<Voice>) => mine === turn && useVoice.setState(v);
  on({ phase: "opening", error: "", said: "", results: [] });
  try {
    const r = await record((n) => (level.now = n));
    if (mine !== turn) return r.cancel();
    rec = r;
    on({ phase: "listening" });
    const audio = await r.done;
    if (mine !== turn) return;
    rec = null;
    if (!audio) return on({ phase: "error", error: "No te escuché. Toca el micrófono y habla." });
    on({ phase: "thinking" });
    const tz = useAppStore.getState().settings.timezone;
    const now = new Date();
    const res = await fetch(`/api/voice?${new URLSearchParams({ today: dayKey(now, tz), now: formatTime(now, tz) })}`, { method: "POST", headers: { "content-type": audio.type }, body: audio });
    const data = (await res.json().catch(() => ({}))) as Partial<VoiceResponse> & { error?: string };
    // closed meanwhile: the order is not carried out
    if (mine !== turn) return;
    if (!res.ok || !data.actions) return on({ phase: "error", error: data.error ?? "No se pudo contactar con el asistente." });
    if (!data.actions.length) return on({ phase: "error", said: data.text ?? "", error: "Todavía no sé hacer eso." });
    on({ phase: "done", said: data.text ?? "", left: data.left ?? 0, results: runAll(data.actions, go) });
  } catch (e) {
    on({ phase: "error", error: e instanceof MicError ? e.message : navigator.onLine ? "No se pudo contactar con el asistente." : "Necesitas conexión para usar la voz." });
  }
}

export function VoiceButton({ className }: { className?: string }) {
  const router = useRouter();
  const open = useVoice((s) => s.phase !== "closed");
  return (
    <button
      type="button"
      onClick={() => (open ? close() : void listen(router.push))}
      aria-label="Asistente de voz"
      title="Asistente de voz"
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full border transition-colors [&_svg]:size-[18px]",
        open ? "border-accent/50 bg-accent text-black" : "border-accent/30 bg-accent/12 text-accent hover:bg-accent/20",
        className,
      )}
    >
      <Mic />
    </button>
  );
}

function Bars() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const past = Array<number>(28).fill(0);
    const id = setInterval(() => {
      past.push(level.now);
      past.shift();
      const kids = ref.current?.children;
      if (kids) for (let i = 0; i < kids.length; i++) (kids[i] as HTMLElement).style.transform = `scaleY(${Math.max(0.08, past[i])})`;
    }, 80);
    return () => clearInterval(id);
  }, []);
  return (
    <div ref={ref} aria-hidden className="flex h-12 items-center justify-center gap-1">
      {Array.from({ length: 28 }, (_, i) => (
        <span key={i} className="h-full w-1 rounded-full bg-accent transition-transform duration-75" style={{ transform: "scaleY(0.08)" }} />
      ))}
    </div>
  );
}

function Results() {
  const { results, said, left } = useVoice();
  const undo = (i: number) => {
    results[i].undo?.();
    useVoice.setState({ results: results.map((r, k) => (k === i ? { ...r, undone: true } : r)) });
  };
  return (
    <div className="space-y-3">
      <p className="text-[13px] text-pretty text-muted">“{said}”</p>
      <ul className="scrollbar-thin max-h-[40dvh] space-y-2 overflow-y-auto">
        {results.map((r, i) => (
          <li key={i} className={cn("flex items-center gap-3 rounded-2xl border border-white/8 bg-white/[0.04] p-3", r.undone && "opacity-50")}>
            {r.ok ? <Check className="size-5 shrink-0 text-emerald" /> : <CircleAlert className="size-5 shrink-0 text-orange" />}
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-medium text-pretty", r.undone && "line-through")}>{r.text}</p>
              {r.detail && <p className="mt-0.5 line-clamp-3 text-xs text-muted">{r.detail}</p>}
              {r.href && !r.undone && (
                <Link href={r.href} onClick={close} className="mt-1 inline-block text-xs font-medium text-accent">
                  Ver
                </Link>
              )}
            </div>
            {r.undo && !r.undone && (
              <button type="button" onClick={() => undo(i)} className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 px-3 text-xs font-medium text-muted hover:text-fg">
                <Undo2 className="size-3.5" /> Deshacer
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="text-[11px] text-muted">{left === 1 ? "Te queda 1 orden hoy" : `Te quedan ${left} órdenes hoy`}</p>
    </div>
  );
}

const TITLE: Record<Exclude<Phase, "closed">, string> = { opening: "Abriendo el micrófono", listening: "Te escucho", thinking: "Entendiendo tu orden", done: "Listo", error: "Asistente de voz" };

export function VoicePanel() {
  const router = useRouter();
  const phase = useVoice((s) => s.phase);
  const error = useVoice((s) => s.error);
  const said = useVoice((s) => s.said);
  useEffect(() => {
    if (phase === "closed") return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    // leaving the app turns the microphone off
    const hide = () => document.hidden && rec && close();
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [phase]);

  return (
    <AnimatePresence>
      {phase !== "closed" && (
        <motion.section
          role="dialog"
          aria-label="Asistente de voz"
          data-testid="voice-panel"
          className="glass glass-strong fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md !rounded-3xl p-4 lg:bottom-8"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 aria-live="polite" className="font-display text-base font-semibold tracking-tight">
              {TITLE[phase]}
            </h2>
            <button type="button" onClick={close} aria-label="Cerrar" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-white/5 hover:text-fg [&_svg]:size-4">
              <X />
            </button>
          </div>

          {(phase === "opening" || phase === "listening") && (
            <div className="space-y-4">
              <Bars />
              <ul className="space-y-1 text-center text-[13px] text-muted">
                {EXAMPLES.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
              <button
                type="button"
                disabled={phase === "opening"}
                onClick={() => rec?.stop()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-sm font-semibold text-black disabled:opacity-50"
              >
                <Send className="size-4" /> Enviar
              </button>
              <p className="text-center text-[11px] text-pretty text-muted">Se envía solo cuando terminas de hablar. Tu voz se procesa en Cloudflare y Penguin no la guarda.</p>
            </div>
          )}

          {phase === "thinking" && (
            <div className="grid h-24 place-items-center" role="status" aria-label="Entendiendo tu orden">
              <span className="size-8 animate-spin rounded-full border-2 border-accent/25 border-t-accent" />
            </div>
          )}

          {phase === "error" && (
            <div className="space-y-1.5">
              {said && <p className="text-[13px] text-muted">“{said}”</p>}
              <p className="text-sm text-pretty">{error}</p>
              {said && <p className="text-[13px] text-pretty text-muted">Puedo crear tareas y notas, registrar trades, entrenos y agua, y abrir secciones.</p>}
            </div>
          )}

          {phase === "done" && <Results />}

          {(phase === "done" || phase === "error") && (
            <button
              type="button"
              onClick={() => void listen(router.push)}
              className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-accent/30 bg-accent/12 text-sm font-semibold text-accent"
            >
              <Mic className="size-4" /> Dar otra orden
            </button>
          )}
        </motion.section>
      )}
    </AnimatePresence>
  );
}
