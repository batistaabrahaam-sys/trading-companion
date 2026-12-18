/** Relative times and compact numbers in Spanish. */

export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "ahora";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} d`;
  return new Date(iso).toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year:
      new Date(iso).getFullYear() === new Date(now).getFullYear()
        ? undefined
        : "numeric",
  });
}

export function compact(n: number) {
  if (n < 1000) return String(n);
  if (n < 1_000_000)
    return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(".0", "")} k`;
  return `${(n / 1_000_000).toFixed(1).replace(".0", "")} M`;
}

export const profileHref = (username: string) => `/app/social/u/${username}`;
