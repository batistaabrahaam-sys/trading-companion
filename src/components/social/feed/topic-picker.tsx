"use client";

import { Check } from "lucide-react";
import { SOCIAL_TOPICS } from "@/lib/social/topics";
import { cn } from "@/lib/utils";

/** Up to `max` topics (NASDAQ, Forex, Futures, Price Action...). */
export function TopicPicker({
  value,
  onChange,
  max = 5,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  max?: number;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Temas">
      {SOCIAL_TOPICS.map((t) => {
        const on = value.includes(t.slug);
        const full = !on && value.length >= max;
        return (
          <button
            key={t.slug}
            type="button"
            aria-pressed={on}
            disabled={full}
            onClick={() =>
              onChange(
                on ? value.filter((x) => x !== t.slug) : [...value, t.slug],
              )
            }
            className={cn(
              "rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition disabled:opacity-40",
              on
                ? "border-accent/40 bg-accent/15 text-accent"
                : "border-white/10 text-muted hover:text-fg",
            )}
            data-testid={`topic-${t.slug}`}
          >
            {on && <Check className="mr-1 inline size-3" />}#{t.label}
          </button>
        );
      })}
    </div>
  );
}
