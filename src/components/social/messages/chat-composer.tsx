"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Loader2,
  Mic,
  Paperclip,
  SendHorizontal,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { socialErrorMessage } from "@/lib/social/errors";
import { ACCEPT, MediaError, kindOf } from "@/lib/social/media";
import type { Message, Outgoing } from "@/lib/social/messages";

const MAX_VOICE = 120;
const MAX_TEXT = 4000;

function pickRecorderType() {
  if (typeof MediaRecorder === "undefined") return null;
  for (const t of [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ])
    if (MediaRecorder.isTypeSupported(t)) return t;
  return "";
}

/** Voice notes with MediaRecorder: the microphone is only opened while recording. */
function useVoiceRecorder(onDone: (blob: Blob, seconds: number) => void) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const discard = useRef(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTracks = () =>
    rec.current?.stream.getTracks().forEach((t) => t.stop());

  async function start() {
    const type = pickRecorderType();
    if (type === null || !navigator.mediaDevices?.getUserMedia) {
      toast.error("Tu navegador no permite grabar audio.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const name = (e as DOMException)?.name;
      toast.error(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Permite el acceso al micrófono en tu navegador para enviar notas de voz."
          : name === "NotFoundError"
            ? "No se encontró ningún micrófono."
            : "No se pudo abrir el micrófono.",
      );
      return;
    }
    const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    chunks.current = [];
    discard.current = false;
    r.ondataavailable = (e) => {
      if (e.data.size) chunks.current.push(e.data);
    };
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (timer.current) clearInterval(timer.current);
      setRecording(false);
      const secs = (Date.now() - started.current) / 1000;
      if (discard.current || secs < 1) return;
      onDone(
        new Blob(chunks.current, { type: r.mimeType || type || "audio/webm" }),
        secs,
      );
    };
    rec.current = r;
    started.current = Date.now();
    r.start(250);
    setSeconds(0);
    setRecording(true);
    timer.current = setInterval(() => {
      const s = Math.floor((Date.now() - started.current) / 1000);
      setSeconds(s);
      if (s >= MAX_VOICE && r.state !== "inactive") r.stop();
    }, 250);
  }

  function stop(cancel = false) {
    discard.current = cancel;
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
  }

  useEffect(
    () => () => {
      discard.current = true;
      if (timer.current) clearInterval(timer.current);
      if (rec.current && rec.current.state !== "inactive") rec.current.stop();
      stopTracks();
    },
    [],
  );

  return { recording, seconds, start, stop };
}

export function ChatComposer({
  onSend,
  voiceNotes = true,
  disabledText = "No puedes escribir en este chat",
  disabled,
  replyTo,
  replyAuthor,
  onCancelReply,
  onTyping,
  onSent,
}: {
  /** sends one message (text, photo/PDF or voice note) */
  onSend: (out: Outgoing) => Promise<unknown>;
  voiceNotes?: boolean;
  disabledText?: string;
  disabled?: boolean;
  replyTo: Message | null;
  replyAuthor?: string;
  onCancelReply: () => void;
  onTyping: () => void;
  onSent: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);

  // grow with the text up to ~6 lines
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 148)}px`;
  }, [text]);

  async function send(out: Outgoing, restore?: string) {
    setBusy(true);
    onCancelReply();
    onSent();
    try {
      await onSend({ ...out, replyTo: replyTo?.id ?? null });
    } catch (e) {
      if (restore !== undefined) setText((cur) => cur || restore);
      toast.error(e instanceof MediaError ? e.message : socialErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const voice = useVoiceRecorder(
    (blob) => void send({ kind: "voice", file: blob }),
  );

  function submitText() {
    const body = text.trim();
    if (!body || disabled) return;
    setText("");
    void send({ kind: "text", body }, body);
    area.current?.focus();
  }

  function onFile(f: File | undefined) {
    if (!f) return;
    const k = kindOf(f);
    if (k !== "image" && k !== "file") {
      toast.error(
        "Puedes enviar fotos (JPG, PNG, WebP, GIF) o documentos PDF.",
      );
      return;
    }
    const caption = text.trim();
    setText("");
    void send({ kind: k, file: f, body: caption }, caption);
  }

  return (
    <div className="border-t border-white/6 p-2.5" data-testid="chat-composer">
      {replyTo ? (
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-1.5 text-[12px]">
          <span className="min-w-0 flex-1">
            <span className="font-semibold">Respondiendo a {replyAuthor}</span>
            <span className="block truncate text-muted">
              {replyTo.body || "Archivo adjunto"}
            </span>
          </span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Cancelar respuesta"
            onClick={onCancelReply}
          >
            <X />
          </Button>
        </div>
      ) : null}
      {voice.recording ? (
        <div className="flex items-center gap-2" data-testid="voice-recording">
          <Button
            size="icon"
            variant="ghost"
            aria-label="Descartar nota de voz"
            onClick={() => voice.stop(true)}
          >
            <Trash2 />
          </Button>
          <span className="flex flex-1 items-center gap-2 text-sm">
            <span
              className="size-2.5 animate-pulse rounded-full bg-danger"
              aria-hidden
            />
            Grabando… {Math.floor(voice.seconds / 60)}:
            {String(voice.seconds % 60).padStart(2, "0")}
            <span className="text-xs text-muted">máx. 2:00</span>
          </span>
          <Button
            size="icon"
            variant="primary"
            aria-label="Enviar nota de voz"
            onClick={() => voice.stop(false)}
          >
            <Square className="fill-current" />
          </Button>
        </div>
      ) : (
        <div className="flex items-end gap-1.5">
          <input
            ref={file}
            type="file"
            hidden
            accept={`${ACCEPT.image},${ACCEPT.file}`}
            onChange={(e) => {
              onFile(e.target.files?.[0]);
              e.target.value = "";
            }}
            data-testid="chat-file"
          />
          <Button
            size="icon"
            variant="ghost"
            aria-label="Adjuntar foto o PDF"
            disabled={disabled || busy}
            onClick={() => file.current?.click()}
          >
            <Paperclip />
          </Button>
          <textarea
            ref={area}
            rows={1}
            value={text}
            disabled={disabled}
            maxLength={MAX_TEXT}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value) onTyping();
            }}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                submitText();
              }
            }}
            placeholder={disabled ? disabledText : "Escribe un mensaje"}
            aria-label="Mensaje"
            className="scrollbar-thin max-h-[148px] min-h-10 flex-1 resize-none rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-[14px] leading-snug outline-none placeholder:text-muted focus:border-accent/50 disabled:opacity-50"
            data-testid="chat-input"
          />
          {text.trim() ? (
            <Button
              size="icon"
              variant="primary"
              aria-label="Enviar"
              onClick={submitText}
              disabled={disabled}
              data-testid="chat-send"
            >
              <SendHorizontal />
            </Button>
          ) : !voiceNotes ? (
            <Button size="icon" variant="primary" aria-label="Enviar" disabled>
              {busy ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
            </Button>
          ) : (
            <Button
              size="icon"
              variant="ghost"
              aria-label="Grabar nota de voz"
              disabled={disabled || busy}
              onClick={() => void voice.start()}
              data-testid="voice-start"
            >
              {busy ? <Loader2 className="animate-spin" /> : <Mic />}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
