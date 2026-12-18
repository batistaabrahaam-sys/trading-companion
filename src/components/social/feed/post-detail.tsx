"use client";

import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { usePost } from "@/lib/social/posts";
import { socialErrorMessage } from "@/lib/social/errors";
import { PostCard } from "./post-card";
import { PostSkeleton } from "./post-list";
import { Comments } from "./comments";

export function PostDetail({ id }: { id: string }) {
  const q = usePost(id);
  return (
    <div className="space-y-4">
      <Button asChild variant="ghost" size="sm">
        <Link href="/app/social">
          <ArrowLeft /> Volver al feed
        </Link>
      </Button>
      {q.isPending ? (
        <PostSkeleton />
      ) : q.isError ? (
        <ErrorState
          message={socialErrorMessage(q.error)}
          onRetry={() => void q.refetch()}
        />
      ) : !q.data ? (
        <div className="glass">
          <EmptyState
            icon={<SearchX />}
            title="Publicación no disponible"
            description="Puede que se haya eliminado o que no tengas permiso para verla."
          />
        </div>
      ) : (
        <>
          <PostCard post={q.data} linkToDetail={false} />
          <Comments
            post={
              q.data.repost_of && q.data.body === "" && q.data.original_post
                ? q.data.original_post
                : q.data
            }
          />
        </>
      )}
    </div>
  );
}
