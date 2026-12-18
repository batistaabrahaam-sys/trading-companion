"use client";

import Link from "next/link";
import { Eye } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/panel";
import { Avatar } from "../avatar";
import { profileHref, timeAgo } from "@/lib/social/format";
import { type Story, useStoryViewers } from "@/lib/social/stories";

/** Who saw one of your Moments, with their reaction. Only the author can open it. */
export function ViewersDialog({
  story,
  open,
  onOpenChange,
}: {
  story: Story;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const q = useStoryViewers(story.id, story.author_id, open);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Vistas"
        description="Solo tú ves esta lista."
        className="max-w-sm"
      >
        {q.isPending ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : q.isError ? (
          <p className="text-sm text-danger">
            No se pudieron cargar las vistas.
          </p>
        ) : !q.data.length ? (
          <div className="grid place-items-center gap-2 py-6 text-center text-sm text-muted">
            <Eye className="size-6" />
            Todavía nadie ha visto este Moment.
          </div>
        ) : (
          <ul className="space-y-1" data-testid="story-viewers">
            {q.data.map((v) => (
              <li key={v.viewer_id}>
                <Link
                  href={profileHref(v.profile!.username)}
                  className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-white/[0.05]"
                  onClick={() => onOpenChange(false)}
                >
                  <Avatar profile={v.profile} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">
                      {v.profile!.display_name}
                    </span>
                    <span className="block truncate text-[11px] text-muted">
                      @{v.profile!.username} · {timeAgo(v.viewed_at)}
                    </span>
                  </span>
                  {v.emoji ? <span className="text-lg">{v.emoji}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
