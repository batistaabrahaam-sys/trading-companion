/* Penguin Companion · Floating AI — TradingView content script.
 * Everything lives in one Shadow DOM host: no global CSS, no changes to
 * TradingView's own DOM. Only the bubble/panel receive pointer events. */
(() => {
  if (window.top !== window || document.getElementById("tc-floating-ai-host")) return;

  const UI_KEY = "tcAiUi";
  const CHAT_KEY = "tcAiChat";
  const PANEL = { w: 340, h: 430 };
  const BUBBLE = 52;
  const MAX_HISTORY = 30;
  const MAX_IMG_W = 1600;

  const svg = (d, extra = "") =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
  let crownN = 0;
  const crown = () => {
    const id = `tc-g${++crownN}`;
    return `<svg viewBox="0 0 24 24" aria-hidden="true" class="tc-crown"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d8b4fe"/><stop offset=".55" stop-color="#a855f7"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs><path fill="url(#${id})" d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.24a1 1 0 0 1-.96.74H5.81a1 1 0 0 1-.96-.74L2.02 6.02a.5.5 0 0 1 .8-.52l4.27 3.67a1 1 0 0 0 1.52-.3z"/><path d="M5 20.5h14" stroke="url(#${id})" stroke-width="2" stroke-linecap="round"/></svg>`;
  };
  const I = {
    min: svg('<path d="M5 12h14"/>'),
    close: svg('<path d="M18 6 6 18M6 6l12 12"/>'),
    send: svg('<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>'),
    camera: svg('<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>'),
    trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
    spark: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>'),
  };

  /* ------------------------------ host & shadow ---------------------------- */
  const host = document.createElement("div");
  host.id = "tc-floating-ai-host";
  host.style.cssText = "all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483646;";
  const root = host.attachShadow({ mode: "open" });

  const app = document.createElement("div");
  app.className = "tc-root";
  app.style.visibility = "hidden"; // until the stylesheet is in
  app.innerHTML = `
    <button class="tc-bubble" type="button" aria-label="Abrir Penguin Companion" title="Penguin Companion">${crown()}</button>
    <section class="tc-panel" role="dialog" aria-label="Penguin Companion" hidden>
      <header class="tc-head">
        <span class="tc-logo">${crown()}</span>
        <div class="tc-title">
          <strong>Penguin Companion</strong>
          <span class="tc-status" data-state="pending"><i class="tc-dot"></i><span class="tc-status-text">Conectando…</span></span>
        </div>
        <button class="tc-icon tc-clear" type="button" aria-label="Borrar conversación" title="Borrar conversación">${I.trash}</button>
        <button class="tc-icon tc-min" type="button" aria-label="Minimizar" title="Minimizar">${I.min}</button>
        <button class="tc-icon tc-close" type="button" aria-label="Cerrar y ocultar" title="Cerrar y ocultar">${I.close}</button>
      </header>
      <div class="tc-body" role="log" aria-live="polite"></div>
      <div class="tc-chips" role="group" aria-label="Accesos rápidos">
        <button type="button" class="tc-chip" data-q="analyze">Analizar gráfico</button>
        <button type="button" class="tc-chip" data-q="strategy">Estrategia</button>
        <button type="button" class="tc-chip" data-q="concepts">Conceptos</button>
        <button type="button" class="tc-chip" data-q="plan">Mi plan</button>
      </div>
      <div class="tc-preview" hidden>
        <img alt="Captura adjunta" />
        <div><strong>Captura lista</strong><span>Sólo se envía si pulsas Enviar.</span></div>
        <button type="button" class="tc-icon tc-unattach" aria-label="Quitar captura" title="Quitar">${I.close}</button>
      </div>
      <form class="tc-input">
        <button type="button" class="tc-icon tc-attach" aria-label="Adjuntar captura" aria-haspopup="menu" title="Adjuntar captura">${I.camera}</button>
        <textarea rows="1" maxlength="4000" placeholder="Pregunta lo que quieras…" aria-label="Mensaje"></textarea>
        <button type="submit" class="tc-send" aria-label="Enviar" title="Enviar">${I.send}</button>
      </form>
      <div class="tc-menu" role="menu" hidden>
        <button type="button" role="menuitem" data-act="capture">${I.camera}<span>Capturar esta pestaña</span></button>
        <button type="button" role="menuitem" data-act="file">${I.spark}<span>Elegir imagen…</span></button>
      </div>
      <input type="file" accept="image/png,image/jpeg,image/webp" hidden />
    </section>
    <div class="tc-toast" role="status" hidden></div>`;
  root.appendChild(app);
  // constructable stylesheet: not affected by the page's Content-Security-Policy
  fetch(chrome.runtime.getURL("content.css"))
    .then((r) => r.text())
    .then((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      root.adoptedStyleSheets = [sheet];
    })
    .catch(() => {})
    .finally(() => (app.style.visibility = ""));

  const $ = (s) => app.querySelector(s);
  const bubble = $(".tc-bubble");
  const panel = $(".tc-panel");
  const head = $(".tc-head");
  const body = $(".tc-body");
  const form = $(".tc-input");
  const input = $("textarea");
  const sendBtn = $(".tc-send");
  const menu = $(".tc-menu");
  const fileInput = $('input[type="file"]');
  const preview = $(".tc-preview");
  const statusEl = $(".tc-status");
  const toast = $(".tc-toast");

  // keep TradingView hotkeys / wheel zoom / paste handlers out of our UI
  for (const ev of ["keydown", "keyup", "keypress", "wheel", "paste", "copy", "cut", "contextmenu"]) {
    app.addEventListener(ev, (e) => e.stopPropagation());
  }

  const mount = () => {
    const parent = document.fullscreenElement || document.documentElement;
    if (host.parentNode !== parent) parent.appendChild(host);
  };
  mount();
  document.addEventListener("fullscreenchange", mount);
  setInterval(() => !host.isConnected && mount(), 2000);

  /* --------------------------------- state --------------------------------- */
  let ui = { mode: "bubble", panel: null, bubble: null };
  let history = []; // {role, content, image?: boolean, error?: boolean}
  let attachment = null; // {media_type, data, url}
  let pending = false;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const vw = () => document.documentElement.clientWidth || window.innerWidth;
  const vh = () => document.documentElement.clientHeight || window.innerHeight;
  const defBubble = () => ({ x: vw() - BUBBLE - 64, y: vh() - BUBBLE - 72 });
  const fitBubble = (p) => ({ x: clamp(p.x, 8, vw() - BUBBLE - 8), y: clamp(p.y, 8, vh() - BUBBLE - 8) });
  const panelSize = () => ({ w: Math.min(PANEL.w, vw() - 16), h: Math.min(PANEL.h, vh() - 16) });
  const fitPanel = (p) => {
    const s = panelSize();
    return { x: clamp(p.x, 8, vw() - s.w - 8), y: clamp(p.y, 8, vh() - s.h - 8) };
  };
  const panelNearBubble = () => {
    const b = fitBubble(ui.bubble || defBubble());
    const s = panelSize();
    return fitPanel({ x: b.x + BUBBLE - s.w, y: b.y - s.h - 12 });
  };

  const saveUi = () => chrome.storage.local.set({ [UI_KEY]: ui }).catch(() => {});
  const saveChat = () =>
    chrome.storage.local.set({ [CHAT_KEY]: history.slice(-MAX_HISTORY).map(({ role, content, image, error }) => ({ role, content, image: !!image, error: !!error })) }).catch(() => {});

  function place() {
    const b = fitBubble(ui.bubble || defBubble());
    bubble.style.left = b.x + "px";
    bubble.style.top = b.y + "px";
    const s = panelSize();
    const p = fitPanel(ui.panel || panelNearBubble());
    panel.style.left = p.x + "px";
    panel.style.top = p.y + "px";
    panel.style.width = s.w + "px";
    panel.style.height = s.h + "px";
    // grow from the bubble
    panel.style.transformOrigin = `${clamp(b.x + BUBBLE / 2 - p.x, 0, s.w)}px ${clamp(b.y + BUBBLE / 2 - p.y, 0, s.h)}px`;
  }

  let hideTimer = 0;
  function render(animate = true) {
    place();
    clearTimeout(hideTimer);
    const open = ui.mode === "open";
    app.dataset.mode = ui.mode;
    bubble.hidden = ui.mode !== "bubble";
    if (open) {
      panel.hidden = false;
      if (animate) {
        panel.classList.remove("tc-in");
        void panel.offsetWidth;
      }
      panel.classList.add("tc-in");
      refreshStatus();
    } else if (!panel.hidden) {
      panel.classList.remove("tc-in");
      hideTimer = setTimeout(() => (panel.hidden = true), animate ? 180 : 0);
      menu.hidden = true;
    }
  }

  function setMode(mode) {
    ui.mode = mode;
    saveUi();
    render();
    if (mode === "open") setTimeout(() => input.focus({ preventScroll: true }), 60);
  }

  function showToast(text, ms = 4200) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => (toast.hidden = true), ms);
  }

  /* ---------------------------------- drag --------------------------------- */
  function draggable(handle, get, set, onTap) {
    let start = null;
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button:not(.tc-bubble), textarea")) return;
      const p = get();
      start = { x: e.clientX, y: e.clientY, ox: p.x, oy: p.y, moved: false, id: e.pointerId };
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    handle.addEventListener("pointermove", (e) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 4) return;
      start.moved = true;
      app.classList.add("tc-dragging");
      set({ x: start.ox + dx, y: start.oy + dy });
    });
    const end = (e) => {
      if (!start || e.pointerId !== start.id) return;
      const moved = start.moved;
      start = null;
      app.classList.remove("tc-dragging");
      if (moved) saveUi();
      else if (onTap) onTap();
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  draggable(
    bubble,
    () => fitBubble(ui.bubble || defBubble()),
    (p) => {
      ui.bubble = fitBubble(p);
      ui.panel = null; // panel follows the bubble next time
      place();
    },
    () => setMode("open"),
  );
  bubble.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setMode("open");
    }
  });
  draggable(
    head,
    () => fitPanel(ui.panel || panelNearBubble()),
    (p) => {
      ui.panel = fitPanel(p);
      place();
    },
  );
  window.addEventListener("resize", () => place());

  $(".tc-min").addEventListener("click", () => setMode("bubble"));
  $(".tc-close").addEventListener("click", () => {
    setMode("hidden");
    showToast("Asistente oculto. Pulsa el icono de Penguin Companion en la barra de Chrome (o Alt+Shift+K) para volver a mostrarlo.");
  });
  $(".tc-clear").addEventListener("click", () => {
    history = [];
    saveChat();
    renderMessages();
  });
  panel.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!menu.hidden) menu.hidden = true;
      else setMode("bubble");
    }
  });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "tc:toggle") setMode(ui.mode === "open" ? "bubble" : "open");
  });

  /* -------------------------------- messages ------------------------------- */
  function richText(el, text) {
    // **bold** only; everything else stays plain text (no HTML injection)
    text.split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) {
        const b = document.createElement("strong");
        b.textContent = part.slice(2, -2);
        el.appendChild(b);
      } else el.appendChild(document.createTextNode(part));
    });
  }

  function bubbleFor(m) {
    const el = document.createElement("div");
    el.className = `tc-msg tc-${m.role}${m.error ? " tc-error" : ""}`;
    if (m.imageUrl) {
      const img = document.createElement("img");
      img.src = m.imageUrl;
      img.alt = "Captura enviada";
      el.appendChild(img);
    } else if (m.image) {
      const tag = document.createElement("span");
      tag.className = "tc-tag";
      tag.textContent = "Captura adjunta";
      el.appendChild(tag);
    }
    const p = document.createElement("p");
    richText(p, m.content);
    el.appendChild(p);
    return el;
  }

  function renderMessages() {
    body.textContent = "";
    const hello = document.createElement("div");
    hello.className = "tc-hello";
    hello.innerHTML = `<p class="tc-hi">Hola, ¿en qué te ayudo hoy?</p><p class="tc-sub">Analizo capturas de tu gráfico, repaso tu plan y tus reglas, y te explico conceptos. No doy señales de compra o venta.</p><p class="tc-sync"></p>`;
    body.appendChild(hello);
    history.forEach((m) => body.appendChild(bubbleFor(m)));
    if (pending) {
      const t = document.createElement("div");
      t.className = "tc-msg tc-assistant tc-typing";
      t.setAttribute("aria-label", "Escribiendo");
      t.innerHTML = "<i></i><i></i><i></i>";
      body.appendChild(t);
    }
    updateSyncLine();
    body.scrollTop = body.scrollHeight;
  }

  let lastStatus = null;
  function updateSyncLine() {
    const el = body.querySelector(".tc-sync");
    if (!el || !lastStatus) return;
    const d = lastStatus.data;
    if (d) {
      const mins = Math.round((Date.now() - Date.parse(d.syncedAt)) / 60000);
      const when = mins < 1 ? "ahora" : mins < 60 ? `hace ${mins} min` : mins < 1440 ? `hace ${Math.round(mins / 60)} h` : `hace ${Math.round(mins / 1440)} d`;
      const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
      el.textContent = `Tu plan: ${pl(d.rules, "regla", "reglas")}, ${pl(d.sessions, "sesión", "sesiones")} y ${pl(d.tasks, "tarea", "tareas")} (copiado ${when} desde la app).`;
    } else el.textContent = "Abre Penguin Companion en otra pestaña para que use tus reglas, sesiones y tareas.";
  }

  async function refreshStatus() {
    const s = await chrome.runtime.sendMessage({ type: "tc:status" }).catch(() => null);
    lastStatus = s;
    let state = "err";
    let text = "Sin conexión con Penguin Companion";
    if (s && s.ok) {
      if (!s.configured) {
        state = "warn";
        text = "IA no configurada en el servidor";
      } else if (s.authRequired && !s.signedIn) {
        state = "warn";
        text = "Inicia sesión en Penguin Companion";
      } else {
        state = "ok";
        text = "IA conectada";
      }
    } else if (s && s.reason === "no-endpoint") text = "Servidor sin endpoint de IA";
    statusEl.dataset.state = state;
    statusEl.querySelector(".tc-status-text").textContent = text;
    statusEl.title = s ? `${text} · ${s.server}` : text;
    updateSyncLine();
  }

  /* ------------------------------- attachments ----------------------------- */
  function downscale(dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, MAX_IMG_W / img.naturalWidth);
        const c = document.createElement("canvas");
        c.width = Math.round(img.naturalWidth * scale);
        c.height = Math.round(img.naturalHeight * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => reject(new Error("Imagen no válida"));
      img.src = dataUrl;
    });
  }

  async function attach(dataUrl) {
    const url = await downscale(dataUrl);
    attachment = { media_type: "image/jpeg", data: url.split(",")[1], url };
    preview.querySelector("img").src = url;
    preview.hidden = false;
    input.focus({ preventScroll: true });
  }

  function unattach() {
    attachment = null;
    preview.hidden = true;
  }
  $(".tc-unattach").addEventListener("click", unattach);

  const nextFrames = (ms) => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, ms))));

  // Chrome's own "share this tab" prompt: the user explicitly allows each capture
  async function captureWithPrompt() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) throw new Error("unsupported");
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: { displaySurface: "browser" },
      audio: false,
      preferCurrentTab: true,
      selfBrowserSurface: "include",
      surfaceSwitching: "exclude",
      monitorTypeSurfaces: "exclude",
    });
    try {
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.srcObject = stream;
      await video.play();
      app.style.visibility = "hidden";
      await nextFrames(300); // let a frame without the assistant arrive
      const c = document.createElement("canvas");
      c.width = video.videoWidth;
      c.height = video.videoHeight;
      c.getContext("2d").drawImage(video, 0, 0);
      return c.toDataURL("image/jpeg", 0.9);
    } finally {
      stream.getTracks().forEach((t) => t.stop());
      app.style.visibility = "";
    }
  }

  async function captureTab() {
    menu.hidden = true;
    // 1) silent capture when Chrome already granted this tab to the extension
    //    (activeTab: after clicking the toolbar icon or Alt+Shift+K)
    app.style.visibility = "hidden";
    await nextFrames(60);
    const res = await chrome.runtime.sendMessage({ type: "tc:capture" }).catch(() => null);
    app.style.visibility = "";
    let dataUrl = res && res.ok ? res.dataUrl : null;
    // 2) otherwise ask Chrome for permission to capture this tab
    if (!dataUrl) {
      try {
        dataUrl = await captureWithPrompt();
      } catch (e) {
        const denied = e && (e.name === "NotAllowedError" || e.name === "AbortError");
        showToast(denied ? "Captura cancelada. También puedes usar «Elegir imagen…»." : "Chrome no permitió la captura. Usa «Elegir imagen…».");
        return false;
      }
    }
    await attach(dataUrl);
    return true;
  }

  $(".tc-attach").addEventListener("click", () => {
    menu.hidden = !menu.hidden;
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.act === "capture") captureTab();
    if (b.dataset.act === "file") {
      menu.hidden = true;
      fileInput.click();
    }
  });
  fileInput.addEventListener("change", () => {
    const f = fileInput.files && fileInput.files[0];
    fileInput.value = "";
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) return showToast("La imagen es demasiado grande (máx. 8 MB).");
    const r = new FileReader();
    r.onload = () => attach(String(r.result)).catch(() => showToast("No se pudo leer la imagen."));
    r.readAsDataURL(f);
  });
  input.addEventListener("paste", (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
    if (!item) return;
    e.preventDefault();
    const r = new FileReader();
    r.onload = () => attach(String(r.result)).catch(() => {});
    r.readAsDataURL(item.getAsFile());
  });

  /* ---------------------------------- chat --------------------------------- */
  function autosize() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 96) + "px";
  }
  input.addEventListener("input", autosize);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  async function send(text) {
    text = (text || "").trim();
    if (pending || (!text && !attachment)) return;
    if (!text) text = "Analiza esta captura de mi gráfico.";
    const img = attachment;
    unattach();
    input.value = "";
    autosize();
    history.push({ role: "user", content: text, image: !!img, imageUrl: img ? img.url : undefined });
    pending = true;
    sendBtn.disabled = true;
    renderMessages();
    saveChat();

    const apiHistory = history
      .filter((m) => !m.error)
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.image && m.role === "user" && m !== history[history.length - 1] ? `${m.content}\n[El usuario adjuntó una captura en este mensaje]` : m.content }));
    while (apiHistory.length && apiHistory[0].role !== "user") apiHistory.shift();
    const res = await chrome.runtime
      .sendMessage({ type: "tc:chat", messages: apiHistory, images: img ? [{ media_type: img.media_type, data: img.data }] : [] })
      .catch(() => ({ ok: false, error: "La extensión se ha actualizado: recarga la página de TradingView." }));
    pending = false;
    sendBtn.disabled = false;
    if (res && res.ok) history.push({ role: "assistant", content: res.reply || "…" });
    else history.push({ role: "assistant", content: (res && res.error) || "Error desconocido.", error: true });
    renderMessages();
    saveChat();
    refreshStatus();
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    send(input.value);
  });

  const PROMPTS = {
    strategy: "Ayúdame a revisar mi estrategia para la sesión de hoy según mis reglas y mi plan.",
    plan: "¿Cuál es mi plan de hoy? Resume mis reglas favoritas, mi próxima sesión, el checklist y las tareas pendientes.",
    analyze: "Analiza la captura de mi gráfico: estructura, zonas y niveles visibles, y qué debería comprobar según mis reglas.",
  };
  $(".tc-chips").addEventListener("click", async (e) => {
    const b = e.target.closest(".tc-chip");
    if (!b || pending) return;
    const q = b.dataset.q;
    if (q === "concepts") {
      input.value = "Explícame el concepto de ";
      autosize();
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    } else if (q === "analyze") {
      // capture first, then the user reviews the preview and presses Enviar
      if (await captureTab()) {
        input.value = PROMPTS.analyze;
        autosize();
      }
    } else send(PROMPTS[q]);
  });

  // changes from the options page (e.g. "Restablecer posición") or another tab
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== "local" || !c[UI_KEY] || !c[UI_KEY].newValue) return;
    if (JSON.stringify(c[UI_KEY].newValue) === JSON.stringify(ui)) return;
    ui = { ...ui, ...c[UI_KEY].newValue };
    render(false);
  });

  /* ---------------------------------- boot --------------------------------- */
  chrome.storage.local.get([UI_KEY, CHAT_KEY]).then((s) => {
    if (s[UI_KEY]) ui = { ...ui, ...s[UI_KEY] };
    if (Array.isArray(s[CHAT_KEY])) history = s[CHAT_KEY];
    renderMessages();
    render(false);
  });
})();
