/* Options page: server URL, connection check, copied-data status. */
const DEFAULT_SERVER = "https://trading-companion.penguinsnq.workers.dev";
const $ = (id) => document.getElementById(id);

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function ago(iso) {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(m)) return "";
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  if (m < 1440) return `hace ${Math.round(m / 60)} h`;
  return `hace ${Math.round(m / 1440)} d`;
}

async function check() {
  $("ai").textContent = "Comprobando…";
  $("ai").className = "pill";
  const s = await chrome.runtime.sendMessage({ type: "tc:status" });
  $("server").textContent = s.server;
  $("open-app").href = s.server + "/app";
  let cls = "err";
  let text = "Sin conexión con el servidor";
  if (s.ok) {
    if (!s.configured) {
      cls = "warn";
      text = "IA no configurada en el servidor (falta ANTHROPIC_API_KEY)";
    } else if (s.authRequired && !s.signedIn) {
      cls = "warn";
      text = "Inicia sesión en Trading Companion en este Chrome";
    } else {
      cls = "ok";
      text = "IA conectada";
    }
  } else if (s.reason === "no-endpoint") text = "Esa URL no tiene el endpoint /api/ai";
  else if (s.reason === "http") text = `El servidor respondió ${s.status}`;
  $("ai").textContent = text;
  $("ai").className = "pill " + cls;
  $("data").textContent = s.data
    ? `${plural(s.data.rules, "regla", "reglas")}, ${plural(s.data.sessions, "sesión", "sesiones")}, ${plural(s.data.tasks, "tarea", "tareas")} · copiado ${ago(s.data.syncedAt)}`
    : "Aún no copiados. Abre Trading Companion en una pestaña.";
}

async function load() {
  const { serverUrl } = await chrome.storage.sync.get("serverUrl");
  $("url").value = serverUrl || "";
  const cmds = await chrome.commands.getAll().catch(() => []);
  const c = cmds.find((x) => x.name === "toggle-assistant");
  if (c && c.shortcut) $("shortcut").textContent = c.shortcut;
  else if (c) $("shortcut").textContent = "sin atajo (configúralo en chrome://extensions/shortcuts)";
  check();
}

$("save").addEventListener("click", async () => {
  const raw = $("url").value.trim();
  if (!raw) {
    await chrome.storage.sync.remove("serverUrl");
    $("msg").textContent = "Usando la URL por defecto.";
    return check();
  }
  let url;
  try {
    url = new URL(raw);
  } catch {
    $("msg").textContent = "URL no válida.";
    return;
  }
  const local = url.protocol === "http:" && url.hostname === "localhost";
  if (url.protocol !== "https:" && !local) {
    $("msg").textContent = "Usa una URL https:// (o http://localhost para desarrollo).";
    return;
  }
  const origin = url.origin;
  if (origin !== DEFAULT_SERVER && !local) {
    // must be requested from this click
    const granted = await chrome.permissions.request({ origins: [origin + "/*"] });
    if (!granted) {
      $("msg").textContent = "Sin permiso para ese dominio: no se ha cambiado.";
      return;
    }
  }
  await chrome.storage.sync.set({ serverUrl: origin });
  $("url").value = origin;
  $("msg").textContent = "Guardado. Recarga la pestaña de Trading Companion para copiar tus datos.";
  check();
});

$("check").addEventListener("click", check);
$("clear").addEventListener("click", async () => {
  await chrome.runtime.sendMessage({ type: "tc:clear-snapshot" });
  $("msg").textContent = "Datos copiados borrados.";
  check();
});
$("reset").addEventListener("click", async () => {
  await chrome.storage.local.set({ tcAiUi: { mode: "bubble", panel: null, bubble: null } });
  $("msg").textContent = "Listo. El asistente vuelve a su sitio en TradingView.";
});

load();
