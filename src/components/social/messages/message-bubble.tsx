"use client";

import { toast } from "sonner";
import {
  Copy,
  CornerUpLeft,
  FileText,
  Flag,
  Loader2,
  Pin,
  PinOff,
  SmilePlus,
  Trash2,
} from "lucide-react";
import { Menu } from "@/components/ui/menu";
import { useSignedUrl } from "@/lib/social/media";
import { MESSAGE_EMOJIS, type Message } from "@/lib/social/messages";
import type { SocialProfile } from "@/lib/social/types";
import { cn } from "@/lib/utils";
import { Avatar } from "../avatar";
import { MediaGrid } from "../media-view";
import { SafetyNote } from "../safety-note";

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });

function kb(n?: number) {
  if (!n) return "";
  return n > 1048576
    ? `${(n / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;
}

function FileChip({ m }: { m: Message }) {
  const url = useSignedUrl(m.attachment?.path);
  return (
    <a
      href={url ?? undefined}
      target="_blank"
      rel="noopener noreferrer"
      aria-disabled={!url}
      className="flex items-center gap-2.5 rounded-xl bg-black/15 px-3 py-2 text-[13px] hover:bg-black/25"
    >
      <FileText className="size-5 shrink-0" />
      <span className="min-w-0">
        <span className="block truncate font-medium">
          {m.attachment?.name ?? "Documento PDF"}
        </span>
        <span className="block text-[11px] opacity-70">
          PDF {kb(m.attachment?.size)}
        </span>
      </span>
    </a>
  );
}

function Voice({ m }: { m: Message }) {
  const url = useSignedUrl(m.attachment?.path);
  return url ? (
    <audio
      src={url}
      controls
      preload="metadata"
      className="h-10 w-60 max-w-full"
      data-testid="voice-message"
    />
  ) : (
    <span className="flex h-10 items-center gap-2 text-xs opacity-70">
      <Loader2 className="size-3.5 animate-spin" /> Cargando audio…
    </span>
  );
}

function Quote({
  m,
  author,
  mine,
}: {
  m: Message | undefined;
  author: string;
  mine: boolean;
}) {
  return (
    <div
      className={cn(
        "mb-1.5 rounded-lg border-l-2 px-2 py-1 text-[12px]",
        mine ? "border-black/40 bg-black/10" : "border-accent bg-white/[0.05]",
      )}
    >
      <p className="font-semibold opacity-80">{author}</p>
      <p className="line-clamp-2 opacity-80">
        {!m
          ? "Mensaje no disponible"
          : m.deleted_at
            ? "Mensaje eliminado"
            : m.body ||
              (m.kind === "image"
                ? "📷 Foto"
                : m.kind === "voice"
                  ? "🎤 Mensaje de voz"
                  : "📎 Archivo")}
      </p>
    </div>
  );
}

export interface BubbleProps {
  m: Message;
  mine: boolean;
  sender: SocialProfile | null | undefined;
  showSender: boolean;
  replyTo?: Message;
  replyAuthor?: string;
  reactions: { user_id: string; emoji: string }[];
  myEmoji: string | null;
  receipt?: string | null;
  canDelete: boolean;
  onReply: () => void;
  onReact: (emoji: string | null) => void;
  onDelete: () => void;
  onReport: () => void;
  /** channels: pinned state, and a handler when the viewer may pin */
  pinned?: boolean;
  onPin?: () => void;
}

export function MessageBubble(p: BubbleProps) {
  const { m, mine } = p;
  if (m.kind === "system")
    return (
      <p
        className="mx-auto my-2 max-w-[80%] text-center text-[11px] text-muted"
        data-testid="system-message"
      >
        {m.body}
      </p>
    );
  const deleted = !!m.deleted_at;
  const counts = new Map<string, number>();
  for (const r of p.reactions)
    counts.set(r.emoji, (counts.get(r.emoji) ?? 0) + 1);

  return (
    <div
      className={cn(
        "group flex items-end gap-2",
        mine ? "flex-row-reverse" : "",
      )}
      data-testid="message"
      data-mine={mine}
    >
      {!mine ? (
        <span className="w-7 shrink-0">
          {p.showSender ? <Avatar profile={p.sender} size={28} /> : null}
        </span>
      ) : null}
      <div
        className={cn(
          "flex max-w-[78%] flex-col",
          mine ? "items-end" : "items-start",
        )}
      >
        {p.showSender && !mine ? (
          <span className="mb-0.5 px-1 text-[11px] text-muted">
            {p.sender?.display_name ?? "Antiguo miembro"}
          </span>
        ) : null}
        <div className="flex items-center gap-1">
          {mine && !deleted && !m.pending ? <Actions {...p} /> : null}
          <div
            className={cn(
              "rounded-2xl px-3 py-2 text-[14px] leading-snug break-words whitespace-pre-wrap",
              mine
                ? "rounded-br-md bg-accent text-black"
                : "rounded-bl-md border border-white/8 bg-white/[0.06] text-fg",
              deleted &&
                "border border-dashed border-white/15 bg-transparent text-muted italic",
              m.pending && "opacity-60",
              m.kind === "image" && !m.body && !deleted && "p-1",
            )}
          >
            {deleted ? (
              "Mensaje eliminado"
            ) : (
              <>
                {m.reply_to ? (
                  <Quote
                    m={p.replyTo}
                    author={p.replyAuthor ?? ""}
                    mine={mine}
                  />
                ) : null}
                {m.kind === "story_reply" ? (
                  <p className="mb-1 text-[11px] font-semibold opacity-75">
                    Respondió a un Moment
                  </p>
                ) : null}
                {m.kind === "image" && m.attachment ? (
                  <div className={cn("w-60 max-w-full", m.body && "mb-1")}>
                    <MediaGrid
                      media={[
                        {
                          path: m.attachment.path,
                          kind: "image",
                          w: m.attachment.width,
                          h: m.attachment.height,
                        },
                      ]}
                    />
                  </div>
                ) : null}
                {m.kind === "file" && m.attachment ? <FileChip m={m} /> : null}
                {m.kind === "voice" && m.attachment ? <Voice m={m} /> : null}
                {m.pending && m.kind !== "text" && !m.attachment ? (
                  <span className="flex items-center gap-2 text-xs">
                    <Loader2 className="size-3.5 animate-spin" /> Subiendo…
                  </span>
                ) : null}
                {m.body ? <span>{m.body}</span> : null}
              </>
            )}
          </div>
          {!mine && !deleted ? <Actions {...p} /> : null}
        </div>
        {!mine && m.flags.length && !deleted ? (
          <div className="mt-1 max-w-sm">
            <SafetyNote flags={m.flags} />
          </div>
        ) : null}
        {counts.size ? (
          <div className={cn("-mt-1 flex gap-1", mine ? "pr-2" : "pl-2")}>
            {[...counts].map(([e, n]) => (
              <button
                key={e}
                type="button"
                onClick={() => p.onReact(p.myEmoji === e ? null : e)}
                className={cn(
                  "rounded-full border px-1.5 text-[12px] leading-5",
                  p.myEmoji === e
                    ? "border-accent/50 bg-accent/15"
                    : "border-white/10 bg-bg/80",
                )}
                aria-label={`${e} ${n}`}
              >
                {e}
                {n > 1 ? ` ${n}` : ""}
              </button>
            ))}
          </div>
        ) : null}
        <span className="mt-0.5 px-1 text-[10.5px] text-muted">
          {m.pending ? "Enviando…" : time(m.created_at)}
          {p.pinned && !deleted ? " · Fijado" : ""}
          {m.hidden && !deleted ? " · Oculto tras varias denuncias" : ""}
          {p.receipt ? ` · ${p.receipt}` : ""}
        </span>
      </div>
    </div>
  );
}

function Actions(p: BubbleProps) {
  const { m, mine } = p;
  return (
    <div className="flex opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
      <Menu
        label="Reaccionar"
        icon={<SmilePlus />}
        align={mine ? "right" : "left"}
        buttonClassName="size-7"
        items={MESSAGE_EMOJIS.map((e) => ({
          label: p.myEmoji === e ? `${e}  Quitar reacción` : e,
          onSelect: () => p.onReact(p.myEmoji === e ? null : e),
          testId: "message-react",
        }))}
      />
      <Menu
        buttonClassName="size-7"
        align={mine ? "right" : "left"}
        testId="message-menu"
        items={[
          {
            label: "Responder",
            icon: <CornerUpLeft />,
            onSelect: p.onReply,
            testId: "message-reply",
          },
          {
            label: "Copiar texto",
            icon: <Copy />,
            hidden: !m.body,
            onSelect: () =>
              void navigator.clipboard
                ?.writeText(m.body)
                .then(() => toast.success("Copiado"))
                .catch(() => toast.error("No se pudo copiar")),
          },
          {
            label: p.pinned ? "Desfijar" : "Fijar mensaje",
            icon: p.pinned ? <PinOff /> : <Pin />,
            hidden: !p.onPin,
            onSelect: p.onPin,
            testId: "message-pin",
          },
          {
            label: "Eliminar para todos",
            icon: <Trash2 />,
            danger: true,
            hidden: !p.canDelete,
            onSelect: p.onDelete,
            testId: "message-delete",
          },
          {
            label: "Denunciar mensaje",
            icon: <Flag />,
            danger: true,
            hidden: mine,
            onSelect: p.onReport,
          },
        ]}
      />
    </div>
  );
}
