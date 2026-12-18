import Image from "next/image";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return <Image src="/icons/icon-192.png" alt="" width={32} height={32} unoptimized className={cn("size-8 rounded-[9px]", className)} />;
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-[15px] font-semibold tracking-tight">
        Penguin <span className="text-accent">Companion</span>
      </span>
    </span>
  );
}
