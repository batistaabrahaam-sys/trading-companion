/* Penguin Companion service worker: offline app shell, notification clicks and
 * Windows 11 Widgets Board widgets (Edge, manifest "widgets"). */
const VERSION = "tc-v6";
const WIDGET_CACHE = "tc-widgets";
const SHELL = ["/app", "/app/tasks", "/app/sessions", "/app/rules", "/app/notes", "/app/focus", "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(u))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== WIDGET_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  // Immutable build assets: cache-first
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/pdfjs/") || url.pathname.startsWith("/shots/") || url.pathname.startsWith("/station/") || url.pathname.startsWith("/frames/") || url.pathname.startsWith("/flags/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages: network-first, fall back to cache (offline)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/app"))),
    );
  }
});

/* Notices from the server (supabase/functions/push). They arrive with the app closed. */
self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    /* not ours */
  }
  event.waitUntil(
    self.registration.showNotification(d.title || "Penguin Companion", {
      body: d.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: d.tag || undefined,
      renotify: Boolean(d.tag),
      data: { url: d.url || "/app" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification.data && event.notification.data.url;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes("/app"));
      if (!open) return self.clients.openWindow(target || "/app");
      return open.focus().then((c) => (target && c ? c.navigate(target).catch(() => {}) : undefined));
    }),
  );
});

/* ------------------------------------------------------------------------ */
/* Widgets (Windows 11 Widgets Board). The app writes a WidgetSnapshot into   */
/* Cache Storage while it is open; widgets render that cached copy. The OS    */
/* decides how often widgets refresh when the app is closed.                  */
/* ------------------------------------------------------------------------ */
const SNAPSHOT_URL = "/widgets/snapshot.json";
const STATE_URL = "/widgets/state.json";
const TAGS = { "tc-session": "session", "tc-tasks": "tasks", "tc-focus": "focus", "tc-rule": "rule", "tc-note": "note" };
const HREF = { session: "/app/sessions", tasks: "/app/tasks", focus: "/app/focus", rule: "/app/rules", note: "/app/notes" };
const TITLE = { session: "Sesión", tasks: "Tareas", focus: "Focus", rule: "Regla del día", note: "Quick Note" };

async function readJSON(url) {
  try {
    const c = await caches.open(WIDGET_CACHE);
    const r = await c.match(url);
    return r ? await r.json() : null;
  } catch {
    return null;
  }
}
async function writeJSON(url, data) {
  const c = await caches.open(WIDGET_CACHE);
  await c.put(url, new Response(JSON.stringify(data), { headers: { "content-type": "application/json" } }));
}

function dur(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ${m % 60} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}
function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

function cardData(kind, snap, state) {
  const base = { title: TITLE[kind], headline: "", detail: "", lines: [], updated: "", actionTitle: "Abrir", canCycle: false };
  if (!snap) return { ...base, headline: "Abre Penguin Companion", detail: "El widget mostrará tus datos después de abrir la app en este equipo." };
  const tz = snap.timezone || "UTC";
  const fmt = (d) => new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(d);
  const now = Date.now();
  base.updated = `Datos de las ${fmt(new Date(snap.generatedAt))} · se actualiza al abrir la app`;
  if ((snap.disabled || []).includes(kind)) return { ...base, headline: "Widget desactivado", detail: "Actívalo en Ajustes → Widget Studio." };
  const w = (snap.widgets || {})[kind];
  if (!w) return { ...base, headline: "Sin datos", detail: "Abre la app para actualizar." };

  if (kind === "session") {
    if (!w.configured) return { ...base, headline: "Sin sesiones configuradas", detail: "Créalas en Session Planner." };
    const c = w.current;
    if (!c) return { ...base, headline: "Ninguna sesión próxima" };
    const start = Date.parse(c.startsAt), end = Date.parse(c.endsAt);
    let detail;
    if (now < start) detail = `Abre en ${dur(start - now)} · ${c.localStart}`;
    else if (now < end) detail = `Abierta · cierra ${c.localEnd} (en ${dur(end - now)})`;
    else detail = `Finalizó a las ${c.localEnd}`;
    const lines = (w.upcoming || []).map((u) => `${u.name} · ${u.state === "open" ? "abierta" : u.localStart}`);
    return { ...base, headline: c.name, detail: w.showLocalTime ? `${detail} · ahora ${fmt(new Date())}` : detail, lines };
  }
  if (kind === "tasks") {
    const total = w.pending + w.done;
    if (!total) return { ...base, headline: "Sin tareas para hoy", actionTitle: "Ver tareas" };
    return {
      ...base,
      headline: `${w.pending} pendientes`,
      detail: `${w.done}/${total} completadas`,
      lines: w.items.map((i) => `${i.done ? "✓" : "○"} ${i.title}`),
      actionTitle: "Ver tareas",
    };
  }
  if (kind === "focus") {
    const t = w.timer;
    if (!t) return { ...base, headline: "Sin temporizador" };
    const left = t.endAt ? Math.max(0, t.endAt - now) : t.leftMs;
    const status = t.endAt ? (left === 0 ? "Completado" : "En foco") : { paused: "En pausa", idle: "Listo", done: "Completado", running: "En foco" }[t.status];
    const elapsed = Math.max(0, t.totalMs - left);
    return {
      ...base,
      headline: status,
      detail: t.endAt && left > 0 ? `Termina a las ${fmt(new Date(t.endAt))} · quedan ${dur(left)}` : `Restante ${clock(left)} de ${t.minutes} min`,
      lines: w.showElapsed ? [`Transcurrido ${clock(elapsed)}`] : [],
      actionTitle: "Abrir Focus Mode",
    };
  }
  if (kind === "rule") {
    const pool = w.pool || [];
    let r = w.rule;
    const off = (state && state.ruleOffset) || 0;
    if (r && off && pool.length > 1) {
      const i = Math.max(0, pool.findIndex((x) => x.id === r.id));
      r = pool[(i + off) % pool.length];
    }
    if (!r) return { ...base, headline: "Aún no tienes reglas", detail: "Guárdalas en Rule Keeper." };
    return { ...base, headline: r.text, detail: w.showCategory ? r.category : "", canCycle: pool.length > 1 };
  }
  if (kind === "note") {
    const n = w.note;
    if (!n) return { ...base, headline: "Sin notas guardadas", actionTitle: "Abrir Quick Notes" };
    return { ...base, headline: n.content, detail: w.showTags && n.tags.length ? n.tags.map((t) => `#${t}`).join(" ") : "", actionTitle: "Abrir Quick Notes" };
  }
  return base;
}

async function renderWidget(widget) {
  const tag = widget.definition.tag;
  const kind = TAGS[tag];
  if (!kind) return;
  const [snap, state] = await Promise.all([readJSON(SNAPSHOT_URL), readJSON(STATE_URL)]);
  const tpl = await fetch(widget.definition.msAcTemplate).then((r) => r.text());
  await self.widgets.updateByTag(tag, { template: tpl, data: JSON.stringify(cardData(kind, snap, state)) });
}

async function renderAll() {
  if (!self.widgets) return;
  for (const tag of Object.keys(TAGS)) {
    const w = await self.widgets.getByTag(tag);
    if (w && w.instances && w.instances.length) await renderWidget(w);
  }
}

self.addEventListener("widgetinstall", (event) => {
  event.waitUntil(
    (async () => {
      const widget = event.widget;
      const interval = widget.definition.update;
      if (interval && self.registration.periodicSync) {
        const tags = await self.registration.periodicSync.getTags();
        if (!tags.includes(widget.definition.tag)) {
          await self.registration.periodicSync.register(widget.definition.tag, { minInterval: interval * 1000 }).catch(() => {});
        }
      }
      await renderWidget(widget);
    })(),
  );
});

self.addEventListener("widgetuninstall", (event) => {
  event.waitUntil(
    (async () => {
      const w = event.widget;
      if (w.instances.length === 1 && self.registration.periodicSync) await self.registration.periodicSync.unregister(w.definition.tag).catch(() => {});
    })(),
  );
});

self.addEventListener("widgetresume", (event) => event.waitUntil(renderWidget(event.widget)));

self.addEventListener("periodicsync", (event) => {
  if (!TAGS[event.tag] || !self.widgets) return;
  event.waitUntil(self.widgets.getByTag(event.tag).then((w) => w && renderWidget(w)));
});

self.addEventListener("widgetclick", (event) => {
  const kind = TAGS[event.widget && event.widget.definition.tag];
  if (!kind) return;
  if (event.action === "next-rule") {
    event.waitUntil(
      readJSON(STATE_URL)
        .then((st) => writeJSON(STATE_URL, { ...(st || {}), ruleOffset: ((st && st.ruleOffset) || 0) + 1 }))
        .then(() => renderWidget(event.widget)),
    );
    return;
  }
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => c.url.includes("/app"));
      if (open) return open.focus().then((c) => c && c.navigate(HREF[kind]));
      return self.clients.openWindow(HREF[kind]);
    }),
  );
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "widgets:refresh") {
    // a different rule chosen in the app resets the board's manual rotation
    event.waitUntil(
      Promise.all([readJSON(SNAPSHOT_URL), readJSON(STATE_URL)])
        .then(([snap, st]) => {
          const id = snap && snap.widgets && snap.widgets.rule && snap.widgets.rule.rule ? snap.widgets.rule.rule.id : null;
          if (!st || st.ruleBase !== id) return writeJSON(STATE_URL, { ruleOffset: 0, ruleBase: id });
        })
        .then(renderAll)
        .catch(() => {}),
    );
  } else if (d.type === "widgets:status" && event.ports[0]) {
    const port = event.ports[0];
    event.waitUntil(
      (async () => {
        const installed = {};
        if (self.widgets) {
          for (const [tag, kind] of Object.entries(TAGS)) {
            const w = await self.widgets.getByTag(tag).catch(() => null);
            installed[kind] = w && w.instances ? w.instances.length : 0;
          }
        }
        port.postMessage({ supported: !!self.widgets, installed });
      })(),
    );
  }
});
