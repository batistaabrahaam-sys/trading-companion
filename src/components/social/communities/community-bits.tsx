"use client";

import { Globe2, Lock, Megaphone, BookOpen, Hash } from "lucide-react";
import { useSignedUrl } from "@/lib/social/media";
import type {
  Channel,
  Community,
  CommunityRole,
} from "@/lib/social/communities";
import { ROLE_LABEL } from "@/lib/social/communities";
import { cn } from "@/lib/utils";

function hue(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

/** Community cover image, or a gradient with its initial while there is none. */
export function CommunityCover({
  community,
  className,
  initial = true,
}: {
  community: Pick<Community, "id" | "name" | "cover_path">;
  className?: string;
  initial?: boolean;
}) {
  const url = useSignedUrl(community.cover_path);
  const h = hue(community.id);
  return (
    <div
      className={cn("relative overflow-hidden bg-white/[0.04]", className)}
      style={
        url
          ? undefined
          : {
              backgroundImage: `linear-gradient(135deg, hsl(${h} 70% 45% / .55), hsl(${(h + 60) % 360} 70% 40% / .35))`,
            }
      }
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          className="size-full object-cover"
          loading="lazy"
        />
      ) : initial ? (
        <span className="absolute inset-0 grid place-items-center font-display text-2xl font-semibold text-white/85">
          {community.name.slice(0, 1).toUpperCase()}
        </span>
      ) : null}
    </div>
  );
}

export function VisibilityBadge({
  visibility,
}: {
  visibility: Community["visibility"];
}) {
  const Icon = visibility === "private" ? Lock : Globe2;
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-muted">
      <Icon className="size-3" />
      {visibility === "private" ? "Privada" : "Pública"}
    </span>
  );
}

export function RoleBadge({ role }: { role: CommunityRole }) {
  if (role === "member") return null;
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase",
        role === "owner"
          ? "bg-orange/15 text-orange"
          : role === "admin"
            ? "bg-accent/15 text-accent"
            : "bg-white/8 text-fg/80",
      )}
    >
      {ROLE_LABEL[role]}
    </span>
  );
}

export function ChannelIcon({
  kind,
  className,
}: {
  kind: Channel["kind"];
  className?: string;
}) {
  const Icon =
    kind === "announcements"
      ? Megaphone
      : kind === "education"
        ? BookOpen
        : Hash;
  return <Icon className={cn("size-4 shrink-0", className)} aria-hidden />;
}
