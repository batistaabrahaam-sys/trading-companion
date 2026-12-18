import Link from "next/link";
import { profileHref } from "@/lib/social/format";

const TOKEN = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]|@[a-zA-Z0-9_]{3,20})/g;

/** Plain text with links and @mentions made clickable (never renders HTML). */
export function RichText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const parts = text.split(TOKEN);
  return (
    <p
      className={
        className ??
        "text-[14.5px] leading-relaxed whitespace-pre-wrap break-words text-fg/90"
      }
    >
      {parts.map((part, i) => {
        if (i % 2 === 0) return part;
        if (part.startsWith("@"))
          return (
            <Link
              key={i}
              href={profileHref(part.slice(1).toLowerCase())}
              className="font-medium text-accent hover:underline"
            >
              {part}
            </Link>
          );
        return (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="text-accent break-all hover:underline"
          >
            {part.replace(/^https?:\/\//, "").slice(0, 60)}
            {part.replace(/^https?:\/\//, "").length > 60 ? "…" : ""}
          </a>
        );
      })}
    </p>
  );
}

/** Domain of a URL for display ("tradingview.com"). */
export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
