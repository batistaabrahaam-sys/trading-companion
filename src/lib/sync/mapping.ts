const toSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const toCamel = (k: string) => k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export function toRow(entity: Record<string, unknown>, userId: string) {
  const row: Record<string, unknown> = { user_id: userId };
  for (const [k, v] of Object.entries(entity)) row[toSnake(k)] = v;
  return row;
}

export function fromRow<T>(row: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    // server bookkeeping, not part of the entity
    if (k === "user_id" || k === "server_updated_at") continue;
    out[toCamel(k)] = v;
  }
  return out as T;
}

/** Postgres table for a store collection (camelCase collections map to snake_case tables). */
export const tableOf = (col: string) => toSnake(col);
