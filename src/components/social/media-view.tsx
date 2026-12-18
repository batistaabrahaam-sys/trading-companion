"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useSignedUrl } from "@/lib/social/media";
import type { PostMedia } from "@/lib/social/posts";
import { cn } from "@/lib/utils";

function Tile({
  m,
  className,
  onOpen,
}: {
  m: PostMedia;
  className?: string;
  onOpen: () => void;
}) {
  const url = useSignedUrl(m.path);
  if (m.kind === "video")
    return url ? (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className={cn("size-full bg-black object-contain", className)}
        data-testid="post-video"
      />
    ) : (
      <div
        className={cn("skeleton grid size-full place-items-center", className)}
      >
        <Play className="size-6 text-muted" />
      </div>
    );
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn("block size-full overflow-hidden", className)}
      aria-label="Ver imagen"
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover transition duration-300 hover:scale-[1.02]"
          data-testid="post-image"
        />
      ) : (
        <span className="skeleton block size-full" />
      )}
    </button>
  );
}

function Full({ path }: { path: string }) {
  const url = useSignedUrl(path);
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      className="max-h-[80dvh] w-full rounded-xl object-contain"
    />
  ) : (
    <div className="skeleton h-72 rounded-xl" />
  );
}

/** 1-4 photos or videos in a tidy grid; photos open full size. */
export function MediaGrid({ media }: { media: PostMedia[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!media.length) return null;
  const one = media.length === 1 ? media[0] : null;
  const ratio =
    one?.w && one?.h ? Math.min(Math.max(one.w / one.h, 0.75), 1.9) : 16 / 10;
  return (
    <>
      <div
        className={cn(
          "grid gap-1 overflow-hidden rounded-2xl border border-white/8",
          media.length === 1 ? "grid-cols-1" : "grid-cols-2",
          media.length > 2 && "grid-rows-2",
        )}
        style={{
          aspectRatio:
            media.length === 1 ? ratio : media.length === 2 ? 2 : 16 / 10,
        }}
      >
        {media.map((m, i) => (
          <Tile
            key={m.path}
            m={m}
            onOpen={() => setOpen(m.path)}
            className={cn(media.length === 3 && i === 0 && "row-span-2")}
          />
        ))}
      </div>
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent title="Imagen" className="max-w-4xl">
          {open && <Full path={open} />}
        </DialogContent>
      </Dialog>
    </>
  );
}
