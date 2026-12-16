"use client";

import * as S from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root
      className={cn(
        "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-white/10 bg-white/[0.06] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/60 data-[state=checked]:border-accent/50 data-[state=checked]:bg-accent/25 disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <S.Thumb className="block size-4.5 translate-x-0.5 rounded-full bg-muted shadow transition-transform data-[state=checked]:translate-x-[22px] data-[state=checked]:bg-accent data-[state=checked]:shadow-[0_0_12px_rgb(var(--accent)/0.8)]" />
    </S.Root>
  );
}
