"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  Eraser,
  Info,
  Layers,
  Lightbulb,
  Loader2,
  PlayCircle,
  Quote,
  RotateCcw,
  SendHorizontal,
  Sparkles,
  Sprout,
  Telescope,
} from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useCollection } from "@/lib/store/hooks";
import { ApiError, askVideo, type AskBody } from "@/lib/knowledge/api";
import { buildIndex, retrieve } from "@/lib/knowledge/rag";
import { fmtTime, parseClock } from "@/lib/knowledge/time";
import { chunkSegments, type Transcript } from "@/lib/knowledge/transcript";
import type { VideoAnswer, VideoItem } from "@/lib/knowledge/types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { GlassPanel, PanelHeader } from "@/components/ui/panel";
import type { VideoMessage } from "@/types/domain";
import { cn } from "@/lib/utils";
import { MissingKey } from "./shared";
import { useClock, type Clock } from "./player";

type Mode = AskBody["mode"];

const STARTERS = [
  "¿Qué está explicando en este momento?",
  "Resume las ideas clave del vídeo",
  "¿Qué conceptos ICT aparecen y en qué minuto?",
  "¿Qué errores comunes menciona?",
];

/** Plain-text version of an answer: what is sent back as history on the next question. */
function answerText(a: VideoAnswer): string {
  const parts: string[] = [];
  if (a.from_video.status === "no_transcript") parts.push("[Sin transcripción: no sé lo que dice el creador]");
  else if (a.from_video.explanation) {
    const refs = a.from_video.references.map((r) => fmtTime(r.start_sec)).join(", ");
    parts.push(`Lo que explica el creador${refs ? ` (${refs})` : ""}: ${a.from_video.explanation}`);
  }
  if (a.simple_explanation) parts.push(`Explicación sencilla: ${a.simple_explanation}`);
  if (a.additional_info) parts.push(`Información adicional (fuera del vídeo): ${a.additional_info}`);
  return parts.join("\n\n").slice(0, 7_900) || "(sin respuesta)";
}

/** Turns mm:ss / h:mm:ss in a text into buttons that move the player. */
export function Timed({ text, onSeek, max }: { text: string; onSeek: (s: number) => void; max: number }) {
  const parts = text.split(/(\b\d{1,2}:\d{2}(?::\d{2})?\b)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>;
        const sec = parseClock(p);
        if (sec == null || (max > 0 && sec > max + 1)) return <Fragment key={i}>{p}</Fragment>;
        return (
          <button
            key={i}
            type="button"
            onClick={() => onSeek(sec)}
            className="rounded bg-accent/12 px-1 font-semibold text-accent tabular-nums hover:bg-accent/25"
            aria-label={`Ir al minuto ${p}`}
          >
            {p}
          </button>
        );
      })}
    </>
  );
}

function Section({ icon, title, tone, children }: { icon: React.ReactNode; title: string; tone: "accent" | "violet" | "muted"; children: React.ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h4
        className={cn(
          "flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase [&_svg]:size-3.5",
          tone === "accent" ? "text-accent" : tone === "violet" ? "text-violet" : "text-muted",
        )}
      >
        {icon}
        {title}
      </h4>
      <div className="text-[13px] leading-relaxed whitespace-pre-wrap text-fg/90">{children}</div>
    </section>
  );
}

function AnswerView({ a, creator, onSeek, max }: { a: VideoAnswer; creator: string; onSeek: (s: number) => void; max: number }) {
  const fv = a.from_video;
  return (
    <div className="space-y-3.5">
      <Section icon={<BookOpen />} title={`Lo que explica ${creator}`} tone="accent">
        {fv.status === "no_transcript" ? (
          <p className="text-muted">
            Este vídeo no tiene transcripción importada, así que no puedo decir qué explica el creador. Lo de abajo es una explicación general.
          </p>
        ) : fv.status === "not_found" ? (
          <p className="text-muted">
            {fv.explanation ? <Timed text={fv.explanation} onSeek={onSeek} max={max} /> : "No encuentro esto en la transcripción de este vídeo."}
          </p>
        ) : (
          <>
            {fv.status === "partial" && (
              <p className="mb-1 text-[11.5px] text-orange">Respuesta parcial: la transcripción solo cubre una parte de la pregunta.</p>
            )}
            <p>
              <Timed text={fv.explanation} onSeek={onSeek} max={max} />
            </p>
            {!!fv.references.length && (
              <ul className="mt-2.5 space-y-2">
                {fv.references.map((r) => (
                  <li key={r.start_sec} className="glass-inset rounded-xl p-2.5">
                    <Button size="sm" variant="glass" onClick={() => onSeek(r.start_sec)} className="h-7 text-[11px] font-bold tracking-wide text-accent">
                      <PlayCircle /> IR AL MINUTO {fmtTime(r.start_sec)}
                    </Button>
                    {r.quote ? (
                      <p className="mt-1.5 flex gap-1.5 text-[12.5px] text-fg/80 italic">
                        <Quote className="mt-0.5 size-3 shrink-0 text-muted" />«{r.quote}»
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-muted">Momento del vídeo donde lo explica.</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Section>
      {a.simple_explanation && (
        <Section icon={<Lightbulb />} title="Explicación sencilla (IA)" tone="violet">
          <Timed text={a.simple_explanation} onSeek={onSeek} max={max} />
        </Section>
      )}
      {a.additional_info && (
        <Section icon={<Info />} title="Información adicional (fuera del vídeo)" tone="muted">
          <Timed text={a.additional_info} onSeek={onSeek} max={max} />
        </Section>
      )}
    </div>
  );
}

const MODE_LABEL: Record<Mode, string> = {
  ask: "",
  simple: "Explicar sencillo",
  deeper: "Profundizar",
  summary: "Resumir",
};

export function AiPanel({
  video,
  transcript,
  clock,
  onSeek,
  aiReady,
  className,
}: {
  video: VideoItem;
  transcript: Transcript | null;
  clock: Clock;
  onSeek: (sec: number) => void;
  aiReady: boolean | null;
  className?: string;
}) {
  const all = useCollection("videoMessages");
  const messages = useMemo(() => all.filter((m) => m.videoId === video.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt)), [all, video.id]);
  const { time } = useClock(clock);
  const [input, setInput] = useState("");
  const [extra, setExtra] = useState(false);
  const [pending, setPending] = useState<Mode | null>(null);
  const [error, setError] = useState<{ msg: string; retry: () => void } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Index the transcript once per transcript (chunks + BM25 index), not per question.
  const index = useMemo(() => (transcript ? buildIndex(chunkSegments(transcript.segments)) : null), [transcript]);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages.length, pending]);

  const lastAnswer = [...messages].reverse().find((m) => m.role === "assistant" && m.answer) as (VideoMessage & { answer: VideoAnswer }) | undefined;
  const lastQuestion = [...messages].reverse().find((m) => m.role === "user")?.content;
  const suggestions = lastAnswer?.answer.suggested_questions?.length ? lastAnswer.answer.suggested_questions : messages.length ? [] : STARTERS;

  const send = async (question: string, mode: Mode, atOverride?: number | null) => {
    const q = question.trim();
    if (!q || pending) return;
    setError(null);
    const at = atOverride !== undefined ? atOverride : time > 1 ? Math.floor(time) : null;
    const store = useAppStore.getState();
    const base = { videoId: video.id, channelId: video.channelId };

    // Short follow-ups ("¿y eso?", "más ejemplos") are searched together with the previous question.
    const searchText = q.split(/\s+/).length < 5 && lastQuestion ? `${lastQuestion} ${q}` : q;
    const r = index ? retrieve(index, searchText, { mode, atSec: at }) : null;
    const body: AskBody = {
      video: {
        id: video.id,
        title: video.title,
        channelTitle: video.channelTitle,
        publishedAt: video.publishedAt,
        durationSec: video.durationSec || null,
      },
      transcript:
        transcript && r && r.chunks.length
          ? {
              source: transcript.source,
              language: transcript.language,
              strategy: r.strategy,
              totalChunks: index!.chunks.length,
              chunks: r.chunks.map(({ start, end, text }) => ({
                start,
                end,
                text,
              })),
            }
          : null,
      messages: [
        ...messages.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 7_900) })),
        { role: "user" as const, content: q.slice(0, 7_900) },
      ],
      mode,
      atSec: at,
      wantsExtra: extra,
    };

    store.create("videoMessages", {
      ...base,
      role: "user",
      content: q,
      answer: null,
      mode,
    });
    setInput("");
    setPending(mode);
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      const answer = await askVideo(body, ctl.signal);
      useAppStore.getState().create("videoMessages", {
        ...base,
        role: "assistant",
        content: answerText(answer),
        answer,
        mode,
      });
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const msg = e instanceof ApiError ? e.message : "No se pudo obtener respuesta.";
      setError({ msg, retry: () => send(q, mode, at) });
    } finally {
      if (abort.current === ctl) {
        abort.current = null;
        setPending(null);
      }
    }
  };

  const quick = (mode: Exclude<Mode, "ask">) => {
    const here = time > 1 ? fmtTime(time) : null;
    if (mode === "summary")
      return send(here ? `Resume esta parte del vídeo (alrededor de ${here}).` : "Resume el vídeo completo.", "summary", here ? Math.floor(time) : null);
    const topic = input.trim() || lastQuestion || (here ? `lo que explica alrededor de ${here}` : "la idea principal del vídeo");
    return send(mode === "simple" ? `Explícame de forma sencilla: ${topic}` : `Profundiza en: ${topic}`, mode);
  };

  const clear = () => {
    if (!messages.length || !confirm("¿Borrar la conversación de este vídeo?")) return;
    const store = useAppStore.getState();
    messages.forEach((m) => store.remove("videoMessages", m.id));
    toast("Conversación borrada", {
      action: {
        label: "Deshacer",
        onClick: () => messages.forEach((m) => useAppStore.getState().restore("videoMessages", m.id)),
      },
    });
  };

  const disabled = aiReady === false || !!pending;
  const max = video.durationSec;

  return (
    <GlassPanel className={cn("flex min-h-0 flex-col", className)} aria-label="AI Video Companion">
      <PanelHeader
        title="AI Video Companion"
        icon={<Bot />}
        subtitle={
          <span className="flex items-center gap-1.5">
            <span className={cn("size-1.5 rounded-full", aiReady === false ? "bg-orange" : transcript ? "bg-emerald" : "bg-muted")} />
            {aiReady === false ? "IA sin configurar" : transcript ? "Responde con la transcripción del vídeo" : "Sin transcripción: solo respuestas generales"}
          </span>
        }
        action={
          messages.length > 0 && (
            <Button size="icon-sm" variant="ghost" aria-label="Borrar conversación" title="Borrar conversación" onClick={clear}>
              <Eraser />
            </Button>
          )
        }
      />
      {aiReady === false && (
        <div className="mb-3">
          <MissingKey name="ANTHROPIC_API_KEY" what="El asistente necesita la clave de la IA en el servidor." />
        </div>
      )}

      <div ref={scroller} className="scrollbar-thin -mr-2 min-h-0 flex-1 space-y-3 overflow-y-auto pr-2" aria-live="polite">
        {!messages.length && !pending && (
          <div className="glass-inset rounded-xl p-3 text-[12.5px] leading-relaxed text-muted">
            Pregunta lo que quieras sobre este vídeo. Te diré <b className="text-fg">qué explica el creador y en qué minuto</b>, y luego una explicación
            sencilla.
            {!transcript && (
              <p className="mt-2 text-orange">
                Este vídeo aún no tiene transcripción: la IA no sabrá qué dice el creador y lo indicará. Impórtala en el panel «Transcripción».
              </p>
            )}
          </div>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="ml-6 rounded-2xl rounded-br-md bg-accent/14 px-3 py-2 text-[13px] text-fg">
              {MODE_LABEL[m.mode as Mode] && (
                <span className="mb-0.5 block text-[10px] font-semibold tracking-wide text-accent uppercase">{MODE_LABEL[m.mode as Mode]}</span>
              )}
              {m.content}
            </div>
          ) : (
            <div key={m.id} className="glass-inset rounded-2xl rounded-bl-md p-3">
              {m.answer ? (
                <AnswerView a={m.answer as VideoAnswer} creator={video.channelTitle} onSeek={onSeek} max={max} />
              ) : (
                <p className="text-[13px] whitespace-pre-wrap">{m.content}</p>
              )}
            </div>
          ),
        )}
        {pending && (
          <div className="glass-inset flex items-center gap-2 rounded-2xl p-3 text-[12.5px] text-muted">
            <Loader2 className="size-3.5 animate-spin" /> {transcript ? "Buscando en la transcripción y preparando la respuesta…" : "Preparando la respuesta…"}
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/8 p-2.5 text-[12.5px] text-danger">
            <span className="flex-1">{error.msg}</span>
            <Button size="sm" variant="ghost" onClick={error.retry}>
              <RotateCcw /> Reintentar
            </Button>
          </div>
        )}
      </div>

      {!!suggestions.length && !pending && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              disabled={disabled}
              onClick={() => send(s, "ask")}
              className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-left text-[11.5px] text-fg/80 transition hover:border-accent/40 hover:text-fg disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => quick("simple")}>
          <Sprout /> Explicar sencillo
        </Button>
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => quick("deeper")}>
          <Telescope /> Profundizar
        </Button>
        <Button size="sm" variant="outline" disabled={disabled} onClick={() => quick("summary")}>
          <Layers /> {time > 1 ? "Resumir esta parte" : "Resumir"}
        </Button>
      </div>
      <form
        className="mt-2 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input, "ask");
        }}
      >
        <div className="flex-1 space-y-1">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input, "ask");
              }
            }}
            rows={2}
            placeholder={`Pregunta sobre el vídeo… (estás en ${fmtTime(time)})`}
            aria-label="Pregunta para la IA"
            className="min-h-14 resize-none text-[13px]"
          />
          <button
            type="button"
            onClick={() => setExtra((v) => !v)}
            aria-pressed={extra}
            className={cn("inline-flex items-center gap-1 text-[11px] transition", extra ? "text-accent" : "text-muted hover:text-fg")}
          >
            <Sparkles className="size-3" /> {extra ? "Incluir información adicional (fuera del vídeo)" : "Añadir información adicional fuera del vídeo"}
          </button>
        </div>
        <Button type="submit" size="icon" variant="primary" disabled={disabled || !input.trim()} aria-label="Enviar pregunta">
          {pending === "ask" ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
        </Button>
      </form>
    </GlassPanel>
  );
}
