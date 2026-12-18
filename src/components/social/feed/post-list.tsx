"use client";

import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/panel";
import { type FeedKind, useFeed } from "@/lib/social/posts";
import { socialErrorMessage } from "@/lib/social/errors";
import { PostCard } from "./post-card";

export function PostSkeleton() {
  return (
    <div className="glass space-y-3 p-5" aria-hidden>
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-40" />
          <Skeleton className="h-3 w-24" />
        </div>
      </div>
      <Skeleton className="h-3.5 w-full" />
      <Skeleton className="h-3.5 w-4/5" />
      <Skeleton className="h-40 rounded-2xl" />
    </div>
  );
}

/** Infinite list of posts: loads 15 at a time when the end comes into view. */
export function PostList({
  feed,
  empty,
  enabled = true,
}: {
  feed: FeedKind;
  empty: React.ReactNode;
  enabled?: boolean;
}) {
  const q = useFeed(feed, enabled);
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage)
          void fetchNextPage();
      },
      { rootMargin: "800px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (q.isPending)
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Cargando publicaciones"
      >
        <PostSkeleton />
        <PostSkeleton />
      </div>
    );
  if (q.isError)
    return (
      <ErrorState
        message={socialErrorMessage(q.error)}
        onRetry={() => void q.refetch()}
      />
    );
  const posts = q.data.pages.flatMap((p) => p.posts);
  if (!posts.length) return <>{empty}</>;
  return (
    <div className="space-y-4" data-testid="post-list">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
      <div ref={sentinel} />
      {isFetchingNextPage && (
        <p className="flex justify-center py-4 text-muted">
          <Loader2 className="size-5 animate-spin" />
        </p>
      )}
      {!hasNextPage && posts.length > 5 && (
        <p className="py-4 text-center text-xs text-muted">
          Has llegado al final.
        </p>
      )}
    </div>
  );
}

export { EmptyState };
