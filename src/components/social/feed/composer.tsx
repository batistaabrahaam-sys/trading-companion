"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  HelpCircle,
  ImagePlus,
  Library,
  Link2,
  Loader2,
  MessageSquareText,
  Plus,
  Send,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  ACCEPT,
  MediaError,
  type UploadedMedia,
  kindOf,
  removeSocialMedia,
  uploadSocialMedia,
} from "@/lib/social/media";
import {
  type Post,
  type PostKind,
  createPoll,
  createPost,
  postKeys,
} from "@/lib/social/posts";
import { Avatar } from "../avatar";
import { TopicPicker } from "./topic-picker";
import { cn } from "@/lib/utils";

const KINDS: {
  value: PostKind;
  label: string;
  icon: React.ReactNode;
  placeholder: string;
}[] = [
  {
    value: "post",
    label: "Publicación",
    icon: <MessageSquareText />,
    placeholder: "¿Qué has aprendido hoy en el mercado?",
  },
  {
    value: "question",
    label: "Pregunta",
    icon: <HelpCircle />,
    placeholder: "Haz una pregunta a la comunidad…",
  },
  {
    value: "poll",
    label: "Encuesta",
    icon: <BarChart3 />,
    placeholder: "Pregunta de la encuesta…",
  },
  {
    value: "resource",
    label: "Recurso",
    icon: <Library />,
    placeholder: "Comparte un recurso educativo y explica por qué es útil…",
  },
];

const MAX_MEDIA = 4;

interface Picked {
  id: string;
  file: File;
  url: string;
  kind: "image" | "video";
}

/** Post editor: text, photos and videos with preview, links, polls, topics and audience. */
export function Composer({
  quote,
  communityId,
  onDone,
  autoFocus,
  collapsible,
}: {
  quote?: Post;
  communityId?: string;
  onDone?: () => void;
  autoFocus?: boolean;
  collapsible?: boolean;
}) {
  const { userId, profile, me } = useSocial();
  const qc = useQueryClient();
  const [open, setOpen] = useState(!collapsible);
  const [kind, setKind] = useState<PostKind>("post");
  const [body, setBody] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [files, setFiles] = useState<Picked[]>([]);
  const [showLink, setShowLink] = useState(false);
  const [link, setLink] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [hours, setHours] = useState(24);
  const [audience, setAudience] = useState<"public" | "followers">("public");
  const [comments, setComments] = useState<"everyone" | "followers" | "off">(
    "everyone",
  );
  const [busy, setBusy] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(
    () => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.url)),
    [],
  );

  const linkOk = !link || /^https?:\/\/\S+\.\S+$/i.test(link.trim());
  const pollOk = kind !== "poll" || options.filter((o) => o.trim()).length >= 2;
  const hasContent =
    body.trim() ||
    files.length ||
    (quote && kind === "post") ||
    (kind === "resource" && link.trim());
  const ready =
    !!hasContent &&
    linkOk &&
    pollOk &&
    !busy &&
    (kind !== "poll" || !!body.trim());
  const meta = KINDS.find((k) => k.value === kind)!;

  function addFiles(list: FileList | null) {
    if (!list) return;
    const next: Picked[] = [];
    for (const file of Array.from(list)) {
      const k = kindOf(file);
      if (k !== "image" && k !== "video") {
        toast.error(`«${file.name}» no es una foto ni un vídeo compatible.`);
        continue;
      }
      next.push({
        id: crypto.randomUUID(),
        file,
        url: URL.createObjectURL(file),
        kind: k,
      });
    }
    setFiles((cur) => {
      const all = [...cur, ...next];
      if (all.length > MAX_MEDIA)
        toast.message(`Máximo ${MAX_MEDIA} archivos por publicación.`);
      all.slice(MAX_MEDIA).forEach((f) => URL.revokeObjectURL(f.url));
      return all.slice(0, MAX_MEDIA);
    });
  }

  function reset() {
    files.forEach((f) => URL.revokeObjectURL(f.url));
    setFiles([]);
    setBody("");
    setTopics([]);
    setLink("");
    setShowLink(false);
    setOptions(["", ""]);
    setKind("post");
    if (collapsible) setOpen(false);
  }

  async function submit() {
    if (!ready) return;
    const uploaded: UploadedMedia[] = [];
    try {
      if (kind === "poll") {
        setBusy("Publicando…");
        await createPoll({
          body: body.trim(),
          options: options.map((o) => o.trim()).filter(Boolean),
          hours,
          topics,
          audience,
        });
      } else {
        for (let i = 0; i < files.length; i++) {
          setBusy(`Subiendo ${i + 1} de ${files.length}…`);
          uploaded.push(
            await uploadSocialMedia(`posts/${userId}`, files[i].file, [
              "image",
              "video",
            ]),
          );
        }
        setBusy("Publicando…");
        await createPost({
          kind,
          body: body.trim(),
          topics,
          link_url: link.trim() || null,
          media: uploaded,
          audience,
          comments_policy: comments,
          repost_of: quote?.id ?? null,
          community_id: communityId ?? null,
        });
      }
      toast.success(quote ? "Cita publicada" : "Publicado");
      reset();
      void qc.invalidateQueries({ queryKey: postKeys.all });
      void qc.invalidateQueries({ queryKey: ["social", "account"] });
      void qc.invalidateQueries({ queryKey: ["social", "trending"] });
      onDone?.();
    } catch (e) {
      if (uploaded.length) void removeSocialMedia(uploaded.map((u) => u.path));
      toast.error(e instanceof MediaError ? e.message : socialErrorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  if (!open)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="glass flex w-full items-center gap-3 p-3.5 text-left"
        data-testid="composer-open"
      >
        <Avatar profile={profile} size={38} />
        <span className="flex-1 text-sm text-muted">
          ¿Qué has aprendido hoy en el mercado?
        </span>
        <span className="grid size-9 place-items-center rounded-xl bg-accent text-black">
          <Plus className="size-4" />
        </span>
      </button>
    );

  return (
    <div className={cn(!quote && "glass p-4 sm:p-5")} data-testid="composer">
      <div className="flex gap-3">
        <Avatar profile={profile} size={40} className="hidden sm:inline-grid" />
        <div className="min-w-0 flex-1 space-y-3">
          {!quote && (
            <div
              className="flex flex-wrap gap-1.5"
              role="tablist"
              aria-label="Tipo de publicación"
            >
              {KINDS.map((k) => (
                <button
                  key={k.value}
                  type="button"
                  role="tab"
                  aria-selected={kind === k.value}
                  onClick={() => setKind(k.value)}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition [&_svg]:size-3.5",
                    kind === k.value
                      ? "border-accent/40 bg-accent/15 text-accent"
                      : "border-white/10 text-muted hover:text-fg",
                  )}
                  data-testid={`kind-${k.value}`}
                >
                  {k.icon}
                  {k.label}
                </button>
              ))}
            </div>
          )}
          <Textarea
            autoFocus={autoFocus}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={quote ? "Añade tu comentario…" : meta.placeholder}
            maxLength={kind === "poll" ? 300 : 3000}
            rows={kind === "poll" ? 2 : 4}
            className="resize-none border-0 bg-transparent px-0 text-[15px] shadow-none focus-visible:ring-0"
            data-testid="composer-body"
          />

          {kind === "poll" && (
            <div className="space-y-2">
              {options.map((o, i) => (
                <div key={i} className="flex gap-2">
                  <Input
                    value={o}
                    maxLength={80}
                    placeholder={`Opción ${i + 1}`}
                    onChange={(e) =>
                      setOptions((v) =>
                        v.map((x, j) => (j === i ? e.target.value : x)),
                      )
                    }
                    data-testid={`poll-input-${i}`}
                  />
                  {options.length > 2 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Quitar opción"
                      onClick={() =>
                        setOptions((v) => v.filter((_, j) => j !== i))
                      }
                    >
                      <X />
                    </Button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                {options.length < 4 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOptions((v) => [...v, ""])}
                  >
                    <Plus /> Añadir opción
                  </Button>
                )}
                <label className="ml-auto flex items-center gap-2 text-xs text-muted">
                  Duración
                  <Select
                    value={hours}
                    onChange={(e) => setHours(Number(e.target.value))}
                    className="h-8 w-auto text-xs"
                  >
                    <option value={1}>1 hora</option>
                    <option value={24}>1 día</option>
                    <option value={72}>3 días</option>
                    <option value={168}>7 días</option>
                  </Select>
                </label>
              </div>
            </div>
          )}

          <AnimatePresence>
            {files.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {files.map((f) => (
                  <div
                    key={f.id}
                    className="relative aspect-square overflow-hidden rounded-xl border border-white/10 bg-black/30"
                  >
                    {f.kind === "video" ? (
                      <video
                        src={f.url}
                        muted
                        playsInline
                        className="size-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={f.url}
                        alt=""
                        className="size-full object-cover"
                      />
                    )}
                    <button
                      type="button"
                      aria-label="Quitar archivo"
                      onClick={() => {
                        URL.revokeObjectURL(f.url);
                        setFiles((v) => v.filter((x) => x.id !== f.id));
                      }}
                      className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-snow backdrop-blur"
                    >
                      <X className="size-3.5" />
                    </button>
                    {f.kind === "video" && (
                      <span className="absolute bottom-1.5 left-1.5 rounded bg-black/60 px-1.5 text-[10px] text-snow">
                        Vídeo
                      </span>
                    )}
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {(showLink || kind === "resource") && kind !== "poll" && (
            <div>
              <Input
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://… (enlace al recurso)"
                inputMode="url"
                disabled={me.new_account}
                aria-invalid={!linkOk}
                data-testid="composer-link"
              />
              {me.new_account && (
                <p className="mt-1 text-[11px] text-muted">
                  Las cuentas nuevas pueden compartir enlaces pasadas 24 horas.
                </p>
              )}
              {!linkOk && (
                <p className="mt-1 text-[11px] text-danger">
                  El enlace debe empezar por http:// o https://
                </p>
              )}
            </div>
          )}

          {quote && (
            <div className="rounded-xl border border-white/10 p-3 text-[13px] text-fg/80">
              <p className="mb-1 text-xs font-semibold">
                {quote.author?.display_name}{" "}
                <span className="font-normal text-muted">
                  @{quote.author?.username}
                </span>
              </p>
              <p className="line-clamp-3 whitespace-pre-wrap">
                {quote.body || "(publicación con archivos)"}
              </p>
            </div>
          )}

          {!quote && <TopicPicker value={topics} onChange={setTopics} />}

          <div className="flex flex-wrap items-center gap-2 border-t border-white/6 pt-3">
            {kind !== "poll" && !quote && (
              <>
                <input
                  ref={input}
                  type="file"
                  multiple
                  hidden
                  accept={`${ACCEPT.image},${ACCEPT.video}`}
                  onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                  }}
                  data-testid="composer-file"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Añadir fotos o vídeos"
                  disabled={files.length >= MAX_MEDIA}
                  onClick={() => input.current?.click()}
                >
                  <ImagePlus />
                </Button>
                {kind !== "resource" && (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Añadir enlace"
                    aria-pressed={showLink}
                    onClick={() => setShowLink((v) => !v)}
                  >
                    <Link2 />
                  </Button>
                )}
              </>
            )}
            {communityId ? (
              <span className="text-[11.5px] text-muted">
                Visible para quien pueda ver la comunidad
              </span>
            ) : (
              <Select
                value={audience}
                onChange={(e) => setAudience(e.target.value as typeof audience)}
                className="h-8 w-auto text-xs"
                aria-label="Quién puede verla"
              >
                <option value="public">
                  {me.protected
                    ? "Mis seguidores (cuenta protegida)"
                    : "Pública"}
                </option>
                <option value="followers">Solo seguidores</option>
              </Select>
            )}
            {kind !== "poll" && (
              <Select
                value={comments}
                onChange={(e) => setComments(e.target.value as typeof comments)}
                className="h-8 w-auto text-xs"
                aria-label="Quién puede comentar"
              >
                <option value="everyone">Comentan todos</option>
                <option value="followers">Comentan seguidores</option>
                <option value="off">Sin comentarios</option>
              </Select>
            )}
            <div className="ml-auto flex items-center gap-2">
              {collapsible && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={reset}
                  disabled={!!busy}
                >
                  Cancelar
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                disabled={!ready}
                onClick={submit}
                data-testid="composer-submit"
              >
                {busy ? <Loader2 className="animate-spin" /> : <Send />}
                {busy ?? (quote ? "Citar" : "Publicar")}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
