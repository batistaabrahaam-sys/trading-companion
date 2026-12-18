"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Clock3, ImagePlus, Loader2, RefreshCw } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import { ACCEPT, MediaError, kindOf } from "@/lib/social/media";
import { type StoryAudience, createStory } from "@/lib/social/stories";

const AUDIENCE_HELP: Record<StoryAudience, string> = {
  followers: "Lo ven tus seguidores.",
  close_friends: "Solo lo ve tu lista de mejores amigos.",
  public: "Lo ve cualquier persona que pueda ver tu perfil.",
};

/** New Moment: one photo or a video of up to 60 s, a caption and who can see it. */
export function StoryComposer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { userId, me } = useSocial();
  const qc = useQueryClient();
  const [picked, setPicked] = useState<{
    file: File;
    url: string;
    kind: "image" | "video";
  } | null>(null);
  const [tooLong, setTooLong] = useState(false);
  const [caption, setCaption] = useState("");
  const [audience, setAudience] = useState<StoryAudience>("followers");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // Release the preview URL when it is replaced or the dialog unmounts.
  const url = picked?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  function reset() {
    setPicked(null);
    setTooLong(false);
    setCaption("");
    setAudience("followers");
  }

  function pick(list: FileList | null) {
    const file = list?.[0];
    if (!file) return;
    const k = kindOf(file);
    if (k !== "image" && k !== "video") {
      toast.error(
        "Elige una foto (JPG, PNG, WebP o GIF) o un vídeo (MP4, WebM o MOV).",
      );
      return;
    }
    setTooLong(false);
    setPicked({ file, url: URL.createObjectURL(file), kind: k });
  }

  async function publish() {
    if (!picked || tooLong) return;
    setBusy(true);
    try {
      await createStory(userId, picked.file, caption.trim(), audience);
      toast.success("Moment publicado. Desaparece en 24 horas.");
      void qc.invalidateQueries({ queryKey: ["social", "stories"] });
      reset();
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof MediaError ? e.message : socialErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const options: { value: StoryAudience; label: string }[] = [
    { value: "followers", label: "Seguidores" },
    { value: "close_friends", label: "Mejores amigos" },
  ];
  if (!me.protected) options.push({ value: "public", label: "Público" });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (busy) return;
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent
        title="Nuevo Moment"
        description="Una foto o un vídeo corto que desaparece a las 24 horas."
        className="max-w-md"
      >
        <div className="space-y-4" data-testid="story-composer">
          <input
            ref={input}
            type="file"
            hidden
            accept={`${ACCEPT.image},${ACCEPT.video}`}
            data-testid="story-file"
            onChange={(e) => {
              pick(e.target.files);
              e.target.value = "";
            }}
          />
          {picked ? (
            <div className="relative mx-auto aspect-[9/16] max-h-[46dvh] overflow-hidden rounded-2xl border border-white/10 bg-black">
              {picked.kind === "image" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={picked.url}
                  alt="Vista previa del Moment"
                  className="size-full object-contain"
                />
              ) : (
                <video
                  src={picked.url}
                  muted
                  loop
                  autoPlay
                  playsInline
                  className="size-full object-contain"
                  onLoadedMetadata={(e) =>
                    setTooLong(e.currentTarget.duration > 60)
                  }
                />
              )}
              <Button
                size="sm"
                variant="glass"
                className="absolute top-2 right-2"
                onClick={() => input.current?.click()}
                disabled={busy}
              >
                <RefreshCw /> Cambiar
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="glass-inset grid aspect-[9/16] max-h-[40dvh] w-full place-items-center rounded-2xl border border-dashed border-white/15 text-sm text-muted transition hover:border-accent/50 hover:text-fg"
            >
              <span className="grid justify-items-center gap-2">
                <ImagePlus className="size-7" />
                Elegir foto o vídeo
                <span className="text-[11px]">
                  Vídeos de hasta 60 s · máx. 50 MB
                </span>
              </span>
            </button>
          )}
          {tooLong ? (
            <p className="text-xs text-danger">
              Este vídeo dura más de 60 segundos. Recórtalo o elige otro.
            </p>
          ) : null}

          <Textarea
            value={caption}
            onChange={(e) => setCaption(e.target.value.slice(0, 200))}
            placeholder="Añade un texto (opcional)"
            aria-label="Texto del Moment"
            className="min-h-16"
            data-testid="story-caption"
          />
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted">
              ¿Quién puede verlo?
            </p>
            <Segmented
              value={audience}
              onChange={setAudience}
              options={options}
              className="w-full"
              size="sm"
            />
            <p className="text-[11px] text-muted">
              {AUDIENCE_HELP[audience]}
              {me.protected
                ? " Tu cuenta está protegida, así que tus Moments nunca son públicos."
                : ""}
            </p>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[11px] text-muted">
              <Clock3 className="size-3.5" /> Caduca en 24 h
            </span>
            <Button
              variant="primary"
              onClick={() => void publish()}
              disabled={!picked || tooLong || busy}
              data-testid="story-submit"
            >
              {busy ? <Loader2 className="animate-spin" /> : null}
              {busy ? "Subiendo…" : "Publicar Moment"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
