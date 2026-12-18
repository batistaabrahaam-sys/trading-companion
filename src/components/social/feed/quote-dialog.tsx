"use client";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { Post } from "@/lib/social/posts";
import { Composer } from "./composer";

export function QuoteDialog({
  post,
  onClose,
}: {
  post: Post;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent title="Citar publicación" className="max-w-xl">
        <Composer quote={post} onDone={onClose} autoFocus />
      </DialogContent>
    </Dialog>
  );
}
