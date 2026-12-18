"use client";

import Link from "next/link";
import { ChevronRight, Palette } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { MODES, themeMode } from "@/lib/appearance";
import {
  findWallpaper,
  resolveWallpaperId,
  wallpaperThumb,
} from "@/lib/wallpapers";
import { useUserWallpaper } from "@/lib/wallpaper-store";
import { GlassPanel } from "@/components/ui/panel";

const PERF_LABEL = {
  performance: "Rendimiento",
  balanced: "Equilibrado",
  ultra: "Ultra",
} as const;

/** Entry card in Configuración that opens Apariencia y Personalización. */
export function AppearanceLinkCard() {
  const theme = useAppStore((s) => s.settings.theme);
  const a = useAppStore((s) => s.settings.appearance);
  const photo = useUserWallpaper();
  const mode = themeMode(theme);
  const wpId = resolveWallpaperId(a.wallpaperId, mode);
  const thumb =
    a.background === "photo"
      ? photo.url
      : a.background === "wallpaper"
        ? wallpaperThumb(wpId)
        : null;
  const wpName =
    a.background === "photo"
      ? "Tu foto"
      : a.background === "wallpaper"
        ? findWallpaper(wpId)?.name
        : "Efecto";
  return (
    <GlassPanel level="premium" className="min-w-0 xl:col-span-2 !p-0">
      <Link
        href="/app/settings/appearance"
        className="group flex items-center gap-4 rounded-[inherit] p-3 pr-4 sm:p-4"
        data-testid="appearance-link"
      >
        <span className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-bg sm:w-40">
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={thumb}
              alt=""
              className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <span className="app-backdrop absolute inset-0" />
          )}
          <span className="absolute top-[18%] left-[8%] h-[64%] w-[26%] rounded-md border border-white/30 bg-white/20 backdrop-blur-sm" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 font-display text-[15px] font-semibold">
            <Palette className="size-4 text-accent" /> Apariencia y
            Personalización
          </span>
          <span className="mt-0.5 block text-xs text-muted">
            Tema, fondo de pantalla, Liquid Glass, animaciones, acento y
            rendimiento
          </span>
          <span className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
            {[
              MODES.find((m) => m.id === mode)?.label,
              wpName,
              PERF_LABEL[a.perfProfile],
            ]
              .filter(Boolean)
              .map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-muted"
                >
                  {t}
                </span>
              ))}
          </span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
      </Link>
    </GlassPanel>
  );
}
