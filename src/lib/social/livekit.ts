import "server-only";

/**
 * LiveKit access for Live Rooms. Server only: the API key and secret never reach the browser.
 * Configure LIVEKIT_URL (wss://...), LIVEKIT_API_KEY and LIVEKIT_API_SECRET as server
 * variables (Cloudflare: Settings > Variables and Secrets).
 */

export function livekitConfig() {
  const url = process.env.LIVEKIT_URL?.trim() ?? "";
  const key = process.env.LIVEKIT_API_KEY?.trim() ?? "";
  const secret = process.env.LIVEKIT_API_SECRET?.trim() ?? "";
  if (!/^wss?:\/\/\S+$/.test(url) || !key || !secret) return null;
  return { url, key, secret };
}
type Config = NonNullable<ReturnType<typeof livekitConfig>>;

const b64url = (bytes: Uint8Array) => {
  let s = "";
  bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const enc = new TextEncoder();

/** HS256 JWT signed with Web Crypto (works in Node and in Cloudflare Workers). */
async function sign(payload: Record<string, unknown>, secret: string) {
  const head = b64url(enc.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    enc.encode(`${head}.${body}`),
  );
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
}

/**
 * Seconds a token can be used to connect. LiveKit refreshes the token of connected participants
 * (with their current permissions), so a short life only limits how long an old token of someone
 * removed or moved back to listening stays usable.
 */
export const TOKEN_TTL = 10 * 60;

/** Access token for one participant of one room. Audio from the microphone only. */
export async function participantToken(
  cfg: Config,
  p: {
    room: string;
    identity: string;
    name: string;
    canPublish: boolean;
    hidden: boolean;
  },
) {
  const now = Math.floor(Date.now() / 1000);
  return sign(
    {
      iss: cfg.key,
      sub: p.identity,
      name: p.name,
      nbf: now - 10,
      exp: now + TOKEN_TTL,
      video: {
        room: p.room,
        roomJoin: true,
        canSubscribe: true,
        canPublish: p.canPublish,
        canPublishSources: ["microphone"],
        canPublishData: false,
        canUpdateOwnMetadata: false,
        hidden: p.hidden,
      },
    },
    cfg.secret,
  );
}

/** Calls the LiveKit server API (Twirp) with a short-lived admin token for the room. */
async function roomService(
  cfg: Config,
  method: string,
  room: string,
  body: Record<string, unknown>,
) {
  const now = Math.floor(Date.now() / 1000);
  const token = await sign(
    {
      iss: cfg.key,
      nbf: now - 10,
      exp: now + 60,
      video: { room, roomAdmin: true, roomCreate: true },
    },
    cfg.secret,
  );
  const base = cfg.url.replace(/^ws/, "http").replace(/\/+$/, "");
  const res = await fetch(`${base}/twirp/livekit.RoomService/${method}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  // a participant or room that is no longer in LiveKit is already the desired state
  if (!res.ok && res.status !== 404)
    throw new Error(`livekit ${method} ${res.status}`);
}

export const setCanPublish = (
  cfg: Config,
  room: string,
  identity: string,
  canPublish: boolean,
) =>
  roomService(cfg, "UpdateParticipant", room, {
    room,
    identity,
    permission: {
      canSubscribe: true,
      canPublish,
      canPublishData: false,
      canPublishSources: canPublish ? ["MICROPHONE"] : [],
    },
  });

export const removeParticipant = (
  cfg: Config,
  room: string,
  identity: string,
) => roomService(cfg, "RemoveParticipant", room, { room, identity });

export const deleteRoom = (cfg: Config, room: string) =>
  roomService(cfg, "DeleteRoom", room, { room });
