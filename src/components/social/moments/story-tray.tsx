"use client";

import { useState } from "react";
import { Plus, RotateCw } from "lucide-react";
import { Avatar } from "../avatar";
import { useSocial } from "@/lib/social/account";
import {
  type TrayEntry,
  fetchAuthorStories,
  useStoryTray,
} from "@/lib/social/stories";
import { cn } from "@/lib/utils";
import { StoryComposer } from "./story-composer";
import { type StoryGroup, StoryViewer } from "./story-viewer";

export function groupsFromTray(entries: TrayEntry[]): StoryGroup[] {
  return entries.map((e) => ({
    key: `a:${e.author_id}`,
    profile: e.profile,
    load: () => fetchAuthorStories(e.author_id),
  }));
}

function Ring({
  unseen,
  children,
}: {
  unseen: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "grid rounded-full p-[2.5px]",
        unseen
          ? "bg-[conic-gradient(from_200deg,rgb(var(--accent)),#f59e0b,rgb(var(--accent)))]"
          : "bg-white/15",
      )}
    >
      <span className="grid rounded-full bg-bg p-[2px]">{children}</span>
    </span>
  );
}

/** Horizontal Moments tray: your own first, then people you follow, unseen first. */
export function StoryTray({ size = 58 }: { size?: number }) {
  const { userId, profile } = useSocial();
  const tray = useStoryTray();
  const [viewer, setViewer] = useState<{
    groups: StoryGroup[];
    start: number;
  } | null>(null);
  const [composer, setComposer] = useState(false);

  const entries = tray.data ?? [];
  const mine = entries.find((e) => e.author_id === userId);
  const others = entries.filter((e) => e.author_id !== userId);
  const open = (authorId: string) => {
    const idx = entries.findIndex((e) => e.author_id === authorId);
    setViewer({ groups: groupsFromTray(entries), start: Math.max(0, idx) });
  };
  const label = "w-[68px] truncate text-center text-[11px]";

  return (
    <section
      aria-label="Moments"
      className="glass !rounded-2xl px-3 py-3"
      data-testid="story-tray"
    >
      <div className="scrollbar-none flex gap-3 overflow-x-auto">
        <div className="flex shrink-0 flex-col items-center gap-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => (mine ? open(userId) : setComposer(true))}
              aria-label={mine ? "Ver tus Moments" : "Crear un Moment"}
              className="rounded-full focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
              data-testid="story-mine"
            >
              <Ring unseen={!!mine}>
                <Avatar profile={profile} size={size} />
              </Ring>
            </button>
            <button
              type="button"
              onClick={() => setComposer(true)}
              aria-label="Nuevo Moment"
              data-testid="story-new"
              className="absolute -right-0.5 -bottom-0.5 grid size-6 place-items-center rounded-full border-2 border-bg bg-accent text-black"
            >
              <Plus className="size-3.5" strokeWidth={3} />
            </button>
          </div>
          <span className={cn(label, "text-muted")}>Tu Moment</span>
        </div>

        {tray.isPending
          ? [0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex shrink-0 flex-col items-center gap-1.5"
                aria-hidden
              >
                <span
                  className="animate-pulse rounded-full bg-white/[0.06]"
                  style={{ width: size + 9, height: size + 9 }}
                />
                <span className="h-2.5 w-12 animate-pulse rounded bg-white/[0.06]" />
              </div>
            ))
          : null}

        {tray.isError ? (
          <button
            type="button"
            onClick={() => void tray.refetch()}
            className="flex items-center gap-2 self-center px-2 text-xs text-muted hover:text-fg"
          >
            <RotateCw className="size-3.5" /> No se pudieron cargar los Moments.
            Reintentar
          </button>
        ) : null}

        {others.map((e) => (
          <button
            key={e.author_id}
            type="button"
            onClick={() => open(e.author_id)}
            className="flex shrink-0 flex-col items-center gap-1 rounded-xl focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
            aria-label={`Moments de ${e.profile?.display_name ?? "alguien"}${e.unseen ? " (sin ver)" : ""}`}
            data-testid="story-bubble"
            data-unseen={e.unseen}
          >
            <Ring unseen={e.unseen}>
              <Avatar profile={e.profile} size={size} />
            </Ring>
            <span className={cn(label, e.unseen ? "text-fg" : "text-muted")}>
              {e.profile?.display_name ?? "—"}
            </span>
          </button>
        ))}

        {tray.isSuccess && !others.length ? (
          <p className="self-center pr-2 text-xs leading-snug text-muted">
            Aquí aparecen los Moments de las personas que sigues.
            <br />
            Duran 24 horas.
          </p>
        ) : null}
      </div>

      {viewer ? (
        <StoryViewer
          groups={viewer.groups}
          start={viewer.start}
          onClose={() => setViewer(null)}
        />
      ) : null}
      <StoryComposer open={composer} onOpenChange={setComposer} />
    </section>
  );
}
