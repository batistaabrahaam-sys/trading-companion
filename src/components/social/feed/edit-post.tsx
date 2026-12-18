"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { type Post, useEditPost } from "@/lib/social/posts";
import { socialErrorMessage } from "@/lib/social/errors";
import { TopicPicker } from "./topic-picker";

export function EditPostDialog({
  post,
  onClose,
}: {
  post: Post;
  onClose: () => void;
}) {
  const edit = useEditPost();
  const [body, setBody] = useState(post.body);
  const [topics, setTopics] = useState(post.topics);
  const [audience, setAudience] = useState(post.audience);
  const [comments, setComments] = useState(post.comments_policy);
  const empty = !body.trim() && post.media.length === 0 && !post.repost_of;
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        title="Editar publicación"
        description="Se mostrará como «editado»."
        className="max-w-lg"
      >
        <div className="space-y-3">
          <Textarea
            value={body}
            maxLength={3000}
            rows={6}
            onChange={(e) => setBody(e.target.value)}
            data-testid="edit-body"
          />
          <TopicPicker value={topics} onChange={setTopics} />
          <div className="flex flex-wrap gap-2">
            <Segmented
              size="sm"
              value={audience}
              onChange={setAudience}
              options={[
                { value: "public", label: "Pública" },
                { value: "followers", label: "Seguidores" },
              ]}
            />
            <Segmented
              size="sm"
              value={comments}
              onChange={setComments}
              options={[
                { value: "everyone", label: "Comentan todos" },
                { value: "followers", label: "Seguidores" },
                { value: "off", label: "Sin comentarios" },
              ]}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={empty || edit.isPending}
              data-testid="edit-save"
              onClick={() =>
                edit.mutate(
                  {
                    id: post.id,
                    body: body.trim(),
                    topics,
                    audience,
                    comments_policy: comments,
                  },
                  {
                    onSuccess: () => {
                      toast.success("Publicación actualizada");
                      onClose();
                    },
                    onError: (e) => toast.error(socialErrorMessage(e)),
                  },
                )
              }
            >
              {edit.isPending && <Loader2 className="animate-spin" />} Guardar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
