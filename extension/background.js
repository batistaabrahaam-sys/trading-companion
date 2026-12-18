/* Penguin Companion · Floating AI — service worker.
 * Talks to the existing Penguin Companion backend (/api/ai). No API keys here:
 * the key lives only on the Penguin Companion server. */

const DEFAULT_SERVER = "https://trading-companion.penguinsnq.workers.dev";
const SNAPSHOT_KEY = "tcSnapshot";
const MAX_SNAPSHOT_CHARS = 350_000;

async function serverUrl() {
  const { serverUrl } = await chrome.storage.sync.get("serverUrl");
  return (serverUrl || DEFAULT_SERVER).replace(/\/+$/, "");
}

function withTimeout(ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(t) };
}

function localDay(tz) {
  try {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    return p; // YYYY-MM-DD
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function emptySnapshot() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  return { today: localDay(tz), timezone: tz, now: new Date().toISOString(), tasks: [], rules: [], notes: [], sessions: [], goals: [], recaps: [] };
}

async function storedSnapshot() {
  const { [SNAPSHOT_KEY]: s } = await chrome.storage.local.get(SNAPSHOT_KEY);
  return s && s.snapshot ? s : null;
}

async function status() {
  const base = await serverUrl();
  const snap = await storedSnapshot();
  const data = snap
    ? { syncedAt: snap.syncedAt, rules: snap.snapshot.rules.length, sessions: snap.snapshot.sessions.length, tasks: snap.snapshot.tasks.length }
    : null;
  const t = withTimeout(8000);
  try {
    const res = await fetch(`${base}/api/ai`, { method: "GET", credentials: "include", cache: "no-store", signal: t.signal });
    if (!res.ok) return { ok: false, reason: res.status === 404 ? "no-endpoint" : "http", status: res.status, server: base, data };
    const s = await res.json();
    return { ok: true, server: base, configured: !!s.configured, authRequired: !!s.authRequired, signedIn: s.signedIn, data };
  } catch {
    return { ok: false, reason: "offline", server: base, data };
  } finally {
    t.done();
  }
}

async function chat({ messages, images }) {
  const base = await serverUrl();
  const stored = await storedSnapshot();
  const snapshot = stored ? { ...stored.snapshot } : emptySnapshot();
  // refresh the clock: the copy may be hours old
  snapshot.now = new Date().toISOString();
  snapshot.today = localDay(snapshot.timezone);
  const body = {
    client: "extension",
    messages,
    images: images && images.length ? images : undefined,
    snapshot,
    snapshotSyncedAt: stored ? stored.syncedAt : null,
  };
  const t = withTimeout(90_000);
  try {
    const res = await fetch(`${base}/api/ai`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: t.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error || `Error ${res.status} del servidor.` };
    return { ok: true, reply: String(data.reply || "") };
  } catch (e) {
    return { ok: false, error: e && e.name === "AbortError" ? "La IA tardó demasiado en responder." : "No se pudo conectar con Penguin Companion." };
  } finally {
    t.done();
  }
}

function validSnapshot(p) {
  const s = p && p.snapshot;
  return (
    p && p.v === 1 && typeof p.syncedAt === "string" && s &&
    ["tasks", "rules", "notes", "sessions", "goals", "recaps"].every((k) => Array.isArray(s[k])) &&
    typeof s.timezone === "string"
  );
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    switch (msg && msg.type) {
      case "tc:status":
        return status();
      case "tc:chat":
        return chat(msg);
      case "tc:capture": {
        // user-initiated from the assistant; only the visible TradingView tab
        if (!sender.tab || !/^https:\/\/([a-z0-9-]+\.)*tradingview\.com\//.test(sender.tab.url || "")) return { ok: false, error: "Captura no permitida aquí." };
        try {
          const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "jpeg", quality: 85 });
          return { ok: true, dataUrl };
        } catch (e) {
          return { ok: false, error: "no-active-tab", detail: String(e && e.message) };
        }
      }
      case "tc:snapshot": {
        // from bridge.js on the Penguin Companion app only
        const from = (() => { try { return new URL(sender.url || "").origin; } catch { return ""; } })();
        const server = new URL(await serverUrl()).origin;
        if (from !== server && !/^http:\/\/localhost(:\d+)?$/.test(from)) return { ok: false };
        const raw = JSON.stringify(msg.payload || null);
        if (!validSnapshot(msg.payload) || raw.length > MAX_SNAPSHOT_CHARS) return { ok: false };
        await chrome.storage.local.set({ [SNAPSHOT_KEY]: { syncedAt: msg.payload.syncedAt, snapshot: msg.payload.snapshot, from } });
        return { ok: true };
      }
      case "tc:clear-snapshot":
        await chrome.storage.local.remove(SNAPSHOT_KEY);
        return { ok: true };
      default:
        return { ok: false, error: "unknown" };
    }
  })().then(sendResponse, (e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
  return true;
});

async function toggleOn(tab) {
  if (!tab || !tab.id) return;
  if (!/^https:\/\/([a-z0-9-]+\.)*tradingview\.com\//.test(tab.url || "")) {
    chrome.runtime.openOptionsPage();
    return;
  }
  chrome.tabs.sendMessage(tab.id, { type: "tc:toggle" }).catch(() => {});
}

chrome.action.onClicked.addListener(toggleOn);
chrome.commands.onCommand.addListener(async (cmd) => {
  if (cmd !== "toggle-assistant") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  toggleOn(tab);
});

/* custom server: register the bridge for its origin once permission is granted */
async function syncBridgeRegistration() {
  const base = await serverUrl();
  const origin = new URL(base).origin;
  const builtIn = origin === DEFAULT_SERVER || origin.startsWith("http://localhost");
  const existing = await chrome.scripting.getRegisteredContentScripts({ ids: ["tc-bridge-custom"] }).catch(() => []);
  if (existing.length) await chrome.scripting.unregisterContentScripts({ ids: ["tc-bridge-custom"] }).catch(() => {});
  if (builtIn) return;
  if (!(await chrome.permissions.contains({ origins: [origin + "/*"] }))) return;
  await chrome.scripting.registerContentScripts([{ id: "tc-bridge-custom", matches: [origin + "/*"], js: ["bridge.js"], runAt: "document_idle" }]);
}
chrome.storage.onChanged.addListener((c, area) => area === "sync" && c.serverUrl && syncBridgeRegistration());
chrome.permissions.onAdded.addListener(syncBridgeRegistration);
chrome.runtime.onInstalled.addListener(syncBridgeRegistration);
