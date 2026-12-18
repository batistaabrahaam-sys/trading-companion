"use client";

import Link from "next/link";
import { TrendingUp } from "lucide-react";
import { GlassPanel, PanelHeader, Skeleton } from "@/components/ui/panel";
import { useTrendingTopics } from "@/lib/social/posts";
import { topicLabel } from "@/lib/social/topics";
import { cn } from "@/lib/utils";

export const topicHref = (slug: string) =>
  `/app/social/explore?topic=${encodeURIComponent(slug)}`;

/** Topics with the most public posts in the last 3 days. */
export function TrendsCard({ className }: { className?: string }) {
  const q = useTrendingTopics();
  return (
    <GlassPanel level="subtle" className={cn("p-4", className)}>
      <PanelHeader
        title="Tendencias"
        icon={<TrendingUp />}
        subtitle="Últimos 3 días"
      />
      {q.isPending ? (
        <Skeleton className="h-24 rounded-xl" />
      ) : !q.data?.length ? (
        <p className="text-xs text-muted">
          Cuando la comunidad publique, aquí aparecerán los temas más
          comentados.
        </p>
      ) : (
        <ol className="space-y-1" data-testid="trends">
          {q.data.map((t, i) => (
            <li key={t.topic}>
              <Link
                href={topicHref(t.topic)}
                className="flex items-center gap-3 rounded-xl px-2 py-1.5 transition hover:bg-white/[0.05]"
              >
                <span className="w-4 text-xs font-semibold text-muted tabular-nums">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">
                    #{topicLabel(t.topic)}
                  </span>
                  <span className="text-[11px] text-muted">
                    {t.posts} {t.posts === 1 ? "publicación" : "publicaciones"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </GlassPanel>
  );
}
