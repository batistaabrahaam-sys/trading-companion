/* Runs on the Penguin Companion web app. Asks the app for the same AI snapshot
 * its own chat uses (tasks, rules, notes, sessions…) and hands it to the
 * extension, so the TradingView assistant knows your plan. Read-only. */
(() => {
  if (window.top !== window) return;
  const ask = () => window.dispatchEvent(new CustomEvent("tc:request-snapshot"));
  window.addEventListener("tc:snapshot", (e) => {
    try {
      const payload = JSON.parse(e.detail);
      if (payload && payload.v === 1 && payload.snapshot) chrome.runtime.sendMessage({ type: "tc:snapshot", payload }).catch(() => {});
    } catch {
      /* ignore */
    }
  });
  // the app hydrates after load: ask a few times, then while it stays open
  ask();
  setTimeout(ask, 1500);
  setTimeout(ask, 5000);
  setInterval(() => document.visibilityState === "visible" && ask(), 60_000);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && ask());
})();
