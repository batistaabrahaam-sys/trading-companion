"use client";

import { useState } from "react";
import { useSignedUrl } from "@/lib/social/media";
import {
  type Highlight,
  fetchHighlightStories,
  useHighlights,
} from "@/lib/social/stories";
import type { SocialProfile } from "@/lib/social/types";
import { type StoryGroup, StoryViewer } from "./story-viewer";

function Bubble({ h, onOpen }: { h: Highlight; onOpen: () => void }) {
  const cover = useSignedUrl(h.cover_path);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-[72px] shrink-0 flex-col items-center gap-1 rounded-xl focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
      data-testid="highlight-bubble"
    >
      <span className="grid rounded-full bg-white/15 p-[2px]">
        <span
          className="size-16 rounded-full border-2 border-bg bg-gradient-to-br from-accent/30 to-orange/25 bg-cover bg-center"
          style={{ backgroundImage: cover ? `url("${cover}")` : undefined }}
        />
      </span>
      <span className="w-full truncate text-center text-[11px] text-fg/85">
        {h.title}
      </span>
    </button>
  );
}

/** Highlights on a profile: Moments kept after the 24 hours. */
export function HighlightsRow({ owner }: { owner: SocialProfile }) {
  const q = useHighlights(owner.id);
  const [open, setOpen] = useState<StoryGroup | null>(null);
  if (!q.data?.length) return null;
  return (
    <section
      aria-label="Destacadas"
      className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 py-1"
    >
      {q.data.map((h) => (
        <Bubble
          key={h.id}
          h={h}
          onOpen={() =>
            setOpen({
              key: `h:${h.id}`,
              profile: owner,
              title: h.title,
              load: () => fetchHighlightStories(h.id),
            })
          }
        />
      ))}
      {open ? (
        <StoryViewer groups={[open]} onClose={() => setOpen(null)} />
      ) : null}
    </section>
  );
}
