"use client";

import { useEffect } from "react";

const TYPING = "input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=file]), textarea, select, [contenteditable=true]";
const typing = () => !!document.activeElement?.matches(TYPING);

/**
 * iOS can leave the page displaced by the height of the keyboard after it closes (for example, when a
 * dialog with a focused field goes away). Everything "fixed" then shows in the middle of the screen.
 * This asks the browser to place the page again and, while it does not, moves the bottom menu and the
 * wallpaper by the same distance (--vv-shift, see globals.css). With the keyboard open the menu hides.
 */
export function ViewportKeeper() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !window.matchMedia("(pointer: coarse)").matches) return;
    const root = document.documentElement;
    const timers = new Set<number>();
    let frame = 0;

    const displaced = () => !typing() && Math.abs(vv.scale - 1) < 0.01 && vv.offsetTop > 1;
    const place = () => {
      frame = 0;
      const keyboard = typing() && Math.abs(vv.scale - 1) < 0.01 && root.clientHeight - vv.height > 150;
      root.toggleAttribute("data-keyboard", keyboard);
      // how far the bottom of what is seen is from the bottom of the page's own screen
      const shift = displaced() ? Math.round(vv.offsetTop + vv.height - root.clientHeight) : 0;
      if (shift > 1) {
        root.style.setProperty("--vv-shift", `${shift}px`);
        root.setAttribute("data-vv-shift", "");
      } else if (root.hasAttribute("data-vv-shift")) {
        root.removeAttribute("data-vv-shift");
        root.style.removeProperty("--vv-shift");
      }
    };
    const update = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    const nudge = () => {
      if (typing() || Math.abs(vv.scale - 1) >= 0.01) return;
      const y = window.scrollY;
      window.scrollTo({ top: y > 0 ? y - 1 : 1, behavior: "instant" });
      requestAnimationFrame(() => {
        window.scrollTo({ top: y, behavior: "instant" });
        update();
      });
    };
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };

    let height = vv.height;
    const resized = () => {
      // the keyboard went away: some browsers say so without the field losing the focus event
      if (vv.height - height > 120) later(nudge, 350);
      height = vv.height;
      update();
    };
    const blurred = () => {
      later(nudge, 350);
      later(update, 700);
    };
    const shown = () => {
      if (document.visibilityState !== "visible") return;
      later(() => displaced() && nudge(), 300);
    };

    place();
    vv.addEventListener("resize", resized);
    vv.addEventListener("scroll", update);
    window.addEventListener("scroll", update, { passive: true });
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", blurred);
    document.addEventListener("visibilitychange", shown);
    return () => {
      vv.removeEventListener("resize", resized);
      vv.removeEventListener("scroll", update);
      window.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", blurred);
      document.removeEventListener("visibilitychange", shown);
      timers.forEach((id) => window.clearTimeout(id));
      cancelAnimationFrame(frame);
      root.removeAttribute("data-keyboard");
      root.removeAttribute("data-vv-shift");
      root.style.removeProperty("--vv-shift");
    };
  }, []);
  return null;
}
