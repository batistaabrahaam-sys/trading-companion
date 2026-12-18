"use client";

import Link from "next/link";
import { useSignedUrl } from "@/lib/social/media";
import { profileHref } from "@/lib/social/format";
import type { SocialProfile } from "@/lib/social/types";
import { cn } from "@/lib/utils";

type AvatarProfile = Pick<
  SocialProfile,
  "id" | "display_name" | "username" | "avatar_path"
>;

function hue(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

/** Profile picture from the private bucket, with coloured initials while it loads or when there is none. */
export function Avatar({
  profile,
  size = 40,
  className,
  link,
}: {
  profile: AvatarProfile | null | undefined;
  size?: number;
  className?: string;
  link?: boolean;
}) {
  const url = useSignedUrl(profile?.avatar_path);
  const name = profile?.display_name || profile?.username || "?";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const h = profile ? hue(profile.id) : 210;
  const body = (
    <span
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, size * 0.38),
        background: url
          ? undefined
          : `linear-gradient(135deg, hsl(${h} 55% 42%), hsl(${(h + 40) % 360} 60% 30%))`,
      }}
      className={cn(
        "relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-white/10 font-display font-semibold text-snow shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
        className,
      )}
      aria-hidden={link ? undefined : true}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
  if (!link || !profile) return body;
  return (
    <Link
      href={profileHref(profile.username)}
      aria-label={`Perfil de ${name}`}
      className="shrink-0 rounded-full focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:outline-none"
    >
      {body}
    </Link>
  );
}

/** Name + @username, linking to the profile. */
export function NameLine({
  profile,
  className,
  sub,
}: {
  profile: Pick<SocialProfile, "display_name" | "username">;
  className?: string;
  sub?: React.ReactNode;
}) {
  return (
    <div className={cn("min-w-0 leading-tight", className)}>
      <Link
        href={profileHref(profile.username)}
        className="block truncate text-[13.5px] font-semibold text-fg hover:underline"
      >
        {profile.display_name}
      </Link>
      <p className="truncate text-xs text-muted">
        @{profile.username}
        {sub ? <> · {sub}</> : null}
      </p>
    </div>
  );
}
