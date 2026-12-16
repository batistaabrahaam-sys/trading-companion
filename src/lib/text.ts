/** Extracts #tags from free text. Returns content without trailing tag-only noise. */
export function parseTags(input: string) {
  const tags = Array.from(new Set((input.match(/#([\p{L}\p{N}_-]+)/gu) ?? []).map((t) => t.slice(1).toLowerCase())));
  const content = input.trim();
  return { content, tags };
}

export function normalize(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export function matches(haystack: string, q: string) {
  if (!q.trim()) return true;
  const h = normalize(haystack);
  return normalize(q).split(/\s+/).filter(Boolean).every((w) => h.includes(w));
}
