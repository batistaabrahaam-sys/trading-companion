"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useWallpaperUrl } from "@/lib/wallpaper-url";
import { SOCIAL_ROOT, isSocialPath } from "@/lib/social/nav";
import { useAppStore } from "@/lib/store";
import {
  restoreWallpaperFromCloud,
  useUserWallpaper,
} from "@/lib/wallpaper-store";

type Pair<T> = [T, T];
const withAt = <T,>(p: Pair<T>, i: number, v: T): Pair<T> =>
  i === 0 ? [v, p[1]] : [p[0], v];

/**
 * WallpaperManager: the single global background layer of the app shell.
 * Fixed behind every page (never above content). Two image layers crossfade
 * when the wallpaper changes; the first one is painted before hydration by the
 * pre-paint script (CSS variable --wp-url), so a reload shows no flash.
 */
export function WallpaperLayer() {
  const { url, published } = useWallpaperUrl();
  const [layers, setLayers] = useState<Pair<string | null>>([null, null]);
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState<Pair<boolean>>([true, false]);
  const [taken, setTaken] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // first value after hydration: adopt it in the pre-painted layer, without a fade
  if (published && !taken) {
    setTaken(true);
    setLayers([url, null]);
    setVisible([true, false]);
    setActive(0);
  }

  // a new image: decode it first, then fade it in over the current one
  useEffect(() => {
    if (!taken || !url || url === layers[active]) return;
    let cancelled = false;
    const swap = () => {
      if (cancelled) return;
      const next = active === 0 ? 1 : 0;
      setLayers((l) => withAt(l, next, url));
      setVisible((v) => withAt(v, next, true));
      setActive(next);
      window.clearTimeout(timer.current);
      // the previous image stays under the new one until the fade ends, then hides
      timer.current = window.setTimeout(
        () => setVisible((v) => withAt(v, active, false)),
        900,
      );
    };
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    img.decode().then(swap, swap);
    return () => {
      cancelled = true;
    };
  }, [url, taken, layers, active]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // a device without the user's photo downloads it, only if they chose to keep it in their account
  const wantsCloud = useAppStore(
    (s) =>
      s.settings.appearance.background === "photo" &&
      s.settings.appearance.wallpaperCloud,
  );
  const photo = useUserWallpaper();
  const tried = useRef(false);
  useEffect(() => {
    if (!wantsCloud || !photo.ready || photo.url || tried.current) return;
    tried.current = true;
    void restoreWallpaperFromCloud();
  }, [wantsCloud, photo.ready, photo.url]);

  // no image selected (or "Mostrar fondo" off): both layers fade out
  const show = (i: number) => String(!!url && visible[i] && !!layers[i]);
  const style = (i: number) => {
    const u = layers[i];
    return {
      backgroundImage: u ? `url("${u}")` : undefined,
      zIndex: i === active ? 1 : 0,
    } as const;
  };

  return (
    <div
      className="app-bg pointer-events-none fixed inset-0"
      aria-hidden
      data-testid="wallpaper-layer"
    >
      <div
        className="tc-wp tc-wp-pre"
        data-show={taken ? show(0) : undefined}
        style={taken ? style(0) : undefined}
      />
      <div
        className="tc-wp"
        data-show={taken ? show(1) : "false"}
        style={style(1)}
      />
      <div className="tc-wp-dim" style={{ zIndex: 2 }} />
    </div>
  );
}

/**
 * PageTransition: a short fade/rise when the route changes (off with Animaciones or
 * Transiciones off). Social Hub keeps its own shell mounted across its sections and
 * animates only its content (`exact`).
 */
export function PageTransition({
  children,
  exact,
}: {
  children: React.ReactNode;
  exact?: boolean;
}) {
  const path = usePathname();
  const key = !exact && isSocialPath(path) ? SOCIAL_ROOT : path;
  return (
    <div key={key} className="tc-page">
      {children}
    </div>
  );
}
