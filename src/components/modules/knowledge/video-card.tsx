"use client";

import Link from "next/link";
import { CheckCircle2, FileText, Heart } from "lucide-react";
import { CATEGORY_LABEL } from "@/lib/knowledge/categories";
import { fmtDuration } from "@/lib/knowledge/time";
import type { VideoItem } from "@/lib/knowledge/types";
import type { VideoState } from "@/types/domain";
import { cn } from "@/lib/utils";
import { fmtDate } from "./shared";

export function VideoCard({
  video,
  state,
  categories,
  hasTranscript,
  onFavorite,
}: {
  video: VideoItem;
  state?: VideoState | null;
  categories: string[];
  hasTranscript: boolean;
  onFavorite?: () => void;
}) {
  const pct = state && state.durationSec ? Math.min(100, (state.progressSec / state.durationSec) * 100) : 0;
  return (
    <article
      className="glass group relative flex h-full flex-col overflow-hidden !p-0 transition hover:border-accent/30"
      style={{ contentVisibility: "auto", containIntrinsicSize: "320px" }}
    >
      <Link
        href={`/app/knowledge/v/${video.id}`}
        className="flex h-full flex-col outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        aria-label={video.title}
      >
        <div className="relative aspect-video overflow-hidden bg-white/[0.03]">
          {video.thumbnailUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={video.thumbnailUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className="size-full object-cover transition duration-500 group-hover:scale-[1.03]"
            />
          )}
          {video.durationSec > 0 && (
            <span className="absolute right-2 bottom-2 rounded-md bg-black/75 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums">
              {fmtDuration(video.durationSec)}
            </span>
          )}
          {video.live !== "none" && (
            <span className="absolute top-2 left-2 rounded-md bg-danger/90 px-1.5 py-0.5 text-[10px] font-semibold text-white uppercase">
              {video.live === "live" ? "En directo" : "Próximamente"}
            </span>
          )}
          {pct > 0 && (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/15">
              <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
            </div>
          )}
        </div>
        <div className="flex flex-1 flex-col gap-2 p-3.5">
          <h3 className="line-clamp-2 text-[13.5px] leading-snug font-medium text-fg">{video.title}</h3>
          <div className="mt-auto flex items-center gap-2 text-[11px] text-muted">
            <time dateTime={video.publishedAt}>{fmtDate(video.publishedAt)}</time>
            {state?.watched && (
              <span className="inline-flex items-center gap-1 text-emerald">
                <CheckCircle2 className="size-3" /> Visto
              </span>
            )}
            {hasTranscript && (
              <span className="inline-flex items-center gap-1 text-accent" title="Transcripción importada">
                <FileText className="size-3" /> Transcripción
              </span>
            )}
          </div>
          {categories.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {categories.slice(0, 2).map((c) => (
                <span key={c} className="rounded-full border border-white/8 bg-white/[0.04] px-2 py-0.5 text-[10.5px] text-muted">
                  {CATEGORY_LABEL[c] ?? c}
                </span>
              ))}
              {categories.length > 2 && <span className="px-1 text-[10.5px] text-muted">+{categories.length - 2}</span>}
            </div>
          )}
        </div>
      </Link>
      {onFavorite && (
        <button
          type="button"
          onClick={onFavorite}
          aria-pressed={!!state?.favorite}
          aria-label={state?.favorite ? "Quitar de favoritos" : "Añadir a favoritos"}
          className={cn(
            "absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-black/55 backdrop-blur transition hover:bg-black/75",
            state?.favorite ? "text-danger" : "text-white/80 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100",
          )}
        >
          <Heart className={cn("size-4", state?.favorite && "fill-current")} />
        </button>
      )}
    </article>
  );
}
