"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/panel";
import { useSocial } from "@/lib/social/account";
import { socialErrorMessage } from "@/lib/social/errors";
import {
  type Story,
  useHighlights,
  useStoryActions,
} from "@/lib/social/stories";

/** Keeps one of your Moments on your profile after the 24 hours. */
export function HighlightDialog({
  story,
  open,
  onOpenChange,
}: {
  story: Story;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { userId } = useSocial();
  const list = useHighlights(userId);
  const { addToHighlight } = useStoryActions();
  const [title, setTitle] = useState("");

  function save(highlightId?: string) {
    addToHighlight.mutate(
      { story, highlightId, newTitle: highlightId ? undefined : title },
      {
        onSuccess: () => {
          toast.success("Añadido a destacadas");
          setTitle("");
          onOpenChange(false);
        },
        onError: (e) => toast.error(socialErrorMessage(e)),
      },
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Añadir a destacadas"
        description="Las destacadas siguen en tu perfil cuando el Moment caduca. Las ve quien puede ver tu perfil."
        className="max-w-sm"
      >
        <div className="space-y-4">
          {list.isPending ? (
            <Skeleton className="h-10" />
          ) : list.data?.length ? (
            <ul className="space-y-1">
              {list.data.map((h) => (
                <li key={h.id}>
                  <button
                    type="button"
                    disabled={addToHighlight.isPending}
                    onClick={() => save(h.id)}
                    className="flex h-10 w-full items-center rounded-xl px-3 text-left text-[13px] hover:bg-white/[0.06] disabled:opacity-50"
                  >
                    {h.title}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (title.trim()) save();
            }}
          >
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, 30))}
              placeholder="Nueva destacada (p. ej. Backtesting)"
              aria-label="Nombre de la nueva destacada"
              data-testid="highlight-title"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!title.trim() || addToHighlight.isPending}
              data-testid="highlight-create"
            >
              <Plus /> Crear
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
