/** lowercase, no accents, single spaces: for matching and search */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}%:]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}
