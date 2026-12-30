"use client";

import { useState } from "react";
import { frameOf, type FrameDef } from "@/lib/iglu/frames";
import { useFrame } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const STEPS = 10;
const FLAGS = 8;
/** until a country is chosen */
const SAMPLE = ["ar", "es", "br", "mx", "do", "us", "it", "jp"];
const at = (d: FrameDef, photo: number) => {
  const side = photo * d.half;
  return { width: side, height: side, left: `calc(50% - ${side / 2 - ((d.x ?? 0) * photo) / 2}px)`, top: `calc(50% - ${side / 2 + ((d.y ?? 0) * photo) / 2}px)` };
};

/** Small flags around a chrome ring, moved by the wind. */
function Flags({ flag, photo, still }: { flag: string | null; photo: number; still?: boolean }) {
  const w = photo * 0.27;
  return Array.from({ length: FLAGS }, (_, i) => {
    const a = ((i + 0.5) / FLAGS) * 2 * Math.PI;
    const r = photo * 0.63;
    return (
      <span key={i} className="absolute" style={{ width: w, left: `calc(50% + ${Math.sin(a) * r - w / 2}px)`, top: `calc(50% - ${Math.cos(a) * r + w * 0.375}px)`, transform: `rotate(${Math.sin(a) * 14}deg)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/flags/${flag ?? SAMPLE[i]}.webp`} alt="" draggable={false} className={cn("block w-full rounded-[1px] shadow-[0_1px_3px_rgb(0_0_0/0.6)]", !still && "frame-flag")} style={{ animationDelay: `${-i * 0.37}s` }} />
      </span>
    );
  });
}

/** The picture of a frame on top of a photo of `photo` pixels. */
function Art({ def, flag, photo, open, still }: { def: FrameDef; flag: string | null; photo: number; open?: boolean; still?: boolean }) {
  const calm = useAppStore((s) => s.settings.reduceMotion) || still;
  const box = at(def, photo);
  if (def.opens)
    return <span aria-hidden data-testid="helmet" data-open={!!open} className="frame-helmet pointer-events-none absolute" style={{ ...box, backgroundImage: `url(/frames/${def.id}.webp)`, backgroundSize: `${STEPS * 100}% 100%`, backgroundPosition: open ? "100% 0" : "0 0", transitionTimingFunction: `steps(${STEPS - 1})` }} />;
  const file = def.id === "flag" ? "ring" : def.id;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <picture>
        {def.moves && !calm && def.id !== "flag" && <source media="(prefers-reduced-motion: no-preference)" srcSet={`/frames/${file}.webp`} />}
        <img src={`/frames/${file}-still.webp`} alt="" draggable={false} decoding="async" className="absolute max-w-none" style={box} />
      </picture>
      {def.id === "flag" && <Flags flag={flag} photo={photo} still={calm} />}
    </span>
  );
}

/**
 * A frame around `children`, a round picture of `size` pixels. The picture gets smaller and the frame goes over the
 * edge, so the place it takes hardly changes.
 */
export function FrameArt({ frame, flag = null, size, width = 4, open, still, className, children }: { frame: string; flag?: string | null; size: number; width?: number; open?: boolean; still?: boolean; className?: string; children: React.ReactNode }) {
  const def = frameOf(frame);
  if (!def) return children;
  if (def.ring)
    return (
      <span data-testid="member-frame" data-frame={def.id} className={cn("inline-grid shrink-0 rounded-full shadow-[0_4px_14px_-4px_rgb(0_0_0/0.6)]", className)} style={{ padding: width, background: def.ring }}>
        {children}
      </span>
    );
  return (
    <span data-testid="member-frame" data-frame={def.id} className={cn("relative inline-grid shrink-0 place-items-center", className)} style={{ width: size + width * 2, height: size + width * 2 }}>
      <span className="grid" style={{ transform: `scale(${def.fit})` }}>
        {children}
      </span>
      <Art def={def} flag={flag} photo={size * def.fit} open={open} still={still} />
    </span>
  );
}

/**
 * Puts the chosen frame around a picture: the signed-in person's, or the one of `id`. Without one, it stays as it is.
 * A helmet opens with a tap, or with `open` when something else decides it.
 */
export function MemberFrame({ own, id = null, size, width = 4, open, className, children }: { own: boolean; id?: string | null; size: number; width?: number; open?: boolean; className?: string; children: React.ReactNode }) {
  const worn = useFrame(own, id);
  const [tapped, setTapped] = useState(false);
  if (!worn) return children;
  const art = (o?: boolean) => (
    <FrameArt frame={worn.frame} flag={worn.flag} size={size} width={width} open={o} className={className}>
      {children}
    </FrameArt>
  );
  if (open !== undefined || !frameOf(worn.frame)?.opens) return art(open);
  return (
    <button type="button" aria-pressed={tapped} aria-label={tapped ? "Cerrar el casco" : "Abrir el casco y ver la foto"} onClick={() => setTapped((v) => !v)} className="shrink-0 rounded-full">
      {art(tapped)}
    </button>
  );
}
