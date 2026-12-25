/** Minimal Discord REST client: waits when Discord asks to slow down. */
export function discord({ token, base = "https://discord.com/api/v10", fetcher = fetch }) {
  return async function api(method, path, body, { reason, auth = true } = {}) {
    for (let attempt = 0; ; attempt++) {
      const res = await fetcher(base + path, {
        method,
        headers: {
          ...(auth ? { authorization: `Bot ${token}` } : {}),
          ...(body !== undefined ? { "content-type": "application/json" } : {}),
          ...(reason ? { "x-audit-log-reason": encodeURIComponent(reason) } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      if (res.status === 429 && attempt < 6) {
        const wait = Number((await res.json().catch(() => ({}))).retry_after ?? 1);
        await new Promise((r) => setTimeout(r, wait * 1000 + 100));
        continue;
      }
      if (res.status === 204) return null;
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(data)}`);
      return data;
    }
  };
}
