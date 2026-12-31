"use client";

import Link from "next/link";
import { LogoMark } from "@/components/brand";
import { SyncBadge } from "./sync-badge";
import { IgluButton } from "@/components/iglu/iglu";
import { VoiceButton } from "@/components/voice/voice";
import { ProfileMenu } from "./profile-menu";

export function MobileHeader() {
  return (
    <header className="sticky top-0 z-30 -mx-4 mb-4 flex items-center justify-between border-b border-white/5 bg-bg/70 px-4 pt-[max(0.75rem,var(--safe-top))] pb-3 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:hidden">
      <Link href="/app" className="flex items-center gap-2" aria-label="Dashboard">
        <LogoMark className="size-7" />
        <span className="font-display text-sm font-semibold tracking-tight">Companion</span>
      </Link>
      <div className="flex items-center gap-3">
        <SyncBadge compact />
        <VoiceButton />
        <IgluButton className="size-9" />
        <ProfileMenu className="[&>button]:size-9" />
      </div>
    </header>
  );
}
