"use client";

import { memo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Check, ExternalLink, Flag, Heart, ImageOff, Loader2, MapPin, Play, Star, TriangleAlert, type LucideIcon } from "lucide-react";
import type { BoardItem, BoardMark, BoardShapeItem, BoardTextStyle } from "@/types/domain";
import { YT_HOST } from "@/lib/youtube-iframe";
import { decodePts, fontCss, hostOf, pathOf } from "@/lib/station/model";
import { useStationImage } from "@/lib/station/images";

export const MARK_ICON: Record<BoardMark, LucideIcon> = { pin: MapPin, star: Star, check: Check, alert: TriangleAlert, heart: Heart, flag: Flag, up: ArrowUpRight, down: ArrowDownRight };

export const textCss = (s: BoardTextStyle): React.CSSProperties => ({
  color: s.color,
  fontFamily: fontCss(s.font),
  fontSize: s.size,
  lineHeight: 1.3,
  fontWeight: s.bold ? 700 : 450,
  fontStyle: s.italic ? "italic" : undefined,
  textAlign: s.align ?? "left",
});
export const NOTE_PAD = 18;

function Picture({ id, name }: { id: string; name: string }) {
  const url = useStationImage(id);
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt={name} draggable={false} className="size-full rounded-lg object-cover" />;
  return (
    <div className="grid size-full place-items-center rounded-lg bg-slate-500/20 p-3 text-center text-[13px] text-slate-500">
      {url === undefined ? (
        <Loader2 className="size-5 animate-spin" />
      ) : (
        <span>
          <ImageOff className="mx-auto mb-1 size-5" />
          Esta imagen está en otro dispositivo
        </span>
      )}
    </div>
  );
}

function Video({ yt }: { yt: string }) {
  const [on, setOn] = useState(false);
  if (on)
    return (
      <iframe
        src={`${YT_HOST}/embed/${yt}?autoplay=1&playsinline=1&rel=0`}
        title="Vídeo de YouTube"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        // the top strip stays free, to be able to drag it
        className="absolute inset-x-0 bottom-0 h-[calc(100%-28px)] w-full rounded-b-lg border-0"
      />
    );
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" draggable={false} loading="lazy" className="absolute inset-x-0 bottom-0 h-[calc(100%-28px)] w-full rounded-b-lg object-cover" />
      <button type="button" data-press onClick={() => setOn(true)} aria-label="Reproducir vídeo" className="absolute top-[calc(50%+14px)] left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-black/75 text-white shadow-lg">
        <Play className="ml-0.5 size-6 fill-current" />
      </button>
    </>
  );
}

export function ShapeSvg({ i }: { i: Pick<BoardShapeItem, "shape" | "color" | "width" | "fill" | "fx" | "fy" | "w" | "h"> }) {
  const { w, h, width: s } = i;
  const fill = i.fill ? `${i.color}33` : "none";
  const common = { stroke: i.color, strokeWidth: s, fill, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  if (i.shape === "rect") return <rect x={s / 2} y={s / 2} width={Math.max(0, w - s)} height={Math.max(0, h - s)} rx={Math.min(14, w / 6, h / 6)} {...common} />;
  if (i.shape === "ellipse") return <ellipse cx={w / 2} cy={h / 2} rx={Math.max(0, (w - s) / 2)} ry={Math.max(0, (h - s) / 2)} {...common} />;
  if (i.shape === "diamond") return <path d={`M${w / 2} ${s} L${w - s} ${h / 2} L${w / 2} ${h - s} L${s} ${h / 2}Z`} {...common} />;
  const x1 = i.fx ? w : 0;
  const y1 = i.fy ? h : 0;
  const x2 = w - x1;
  const y2 = h - y1;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const head = 10 + s * 2.4;
  const p = (t: number) => `${x2 - Math.cos(a + t) * head} ${y2 - Math.sin(a + t) * head}`;
  return <path d={`M${x1} ${y1}L${x2} ${y2}${i.shape === "arrow" ? `M${p(0.5)}L${x2} ${y2}L${p(-0.5)}` : ""}`} {...common} fill="none" />;
}

function Content({ i }: { i: BoardItem }) {
  switch (i.t) {
    case "note":
      return (
        <div className="min-h-full w-full rounded-[4px_4px_18px_4px] break-words whitespace-pre-wrap shadow-[0_10px_22px_-10px_rgb(0_0_0/0.45),0_1px_2px_rgb(0_0_0/0.18)]" style={{ ...textCss(i), background: i.paper, padding: NOTE_PAD, minHeight: i.h }}>
          {i.text || <span className="opacity-40">Nota</span>}
        </div>
      );
    case "text":
      return (
        <div className="w-full break-words whitespace-pre-wrap" style={{ ...textCss(i), padding: 4 }}>
          {i.text || " "}
        </div>
      );
    case "pen": {
      const d = pathOf(decodePts(i.d));
      return (
        <svg width={i.w} height={i.h} viewBox={`0 0 ${i.ow} ${i.oh}`} preserveAspectRatio="none" className="pointer-events-none overflow-visible" style={i.hl ? { opacity: 0.42 } : undefined}>
          <path d={d} fill="none" stroke={i.color} strokeWidth={i.width} strokeLinecap="round" strokeLinejoin="round" />
          {/* wider and invisible: easy to grab with a finger */}
          <path d={d} fill="none" stroke="transparent" strokeWidth={Math.max(22, i.width + 12)} strokeLinecap="round" style={{ pointerEvents: "stroke" }} />
        </svg>
      );
    }
    case "shape":
      return (
        // at least 1: a browser does not draw an svg with no height, such as a flat line
        <svg width={Math.max(1, i.w)} height={Math.max(1, i.h)} className="pointer-events-none overflow-visible">
          <ShapeSvg i={i} />
          <g style={{ pointerEvents: i.fill ? "all" : "stroke" }} opacity={0}>
            <ShapeSvg i={{ ...i, width: Math.max(22, i.width + 12) }} />
          </g>
        </svg>
      );
    case "image":
      return <Picture id={i.img} name={i.name} />;
    case "link":
      return (
        <div className="flex size-full items-center gap-3 rounded-2xl border border-black/10 bg-white p-3 text-slate-900 shadow-[0_10px_22px_-12px_rgb(0_0_0/0.45)]">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-900 text-lg font-bold text-white uppercase">{hostOf(i.url)[0]}</span>
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[15px] leading-tight font-semibold break-words">{i.title}</span>
            <span className="block truncate text-[12px] text-slate-500">{hostOf(i.url)}</span>
          </span>
          <a data-press href={i.url} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${i.title}`} className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
            <ExternalLink className="size-[18px]" />
          </a>
        </div>
      );
    case "video":
      return (
        <div className="relative size-full rounded-lg bg-slate-950 shadow-[0_10px_22px_-12px_rgb(0_0_0/0.6)]">
          <span className="flex h-7 items-center px-3 text-[12px] font-medium text-white/70">YouTube</span>
          <Video yt={i.yt} />
        </div>
      );
    case "mark": {
      const Icon = MARK_ICON[i.mark];
      return (
        <span className="grid size-full place-items-center rounded-full text-white shadow-[0_6px_14px_-5px_rgb(0_0_0/0.6)]" style={{ background: i.color }}>
          <Icon style={{ width: "56%", height: "56%" }} strokeWidth={2.4} />
        </span>
      );
    }
  }
}

/** One thing on the board. Only re-renders when it changes. */
export const ItemView = memo(function ItemView({ i, hidden }: { i: BoardItem; hidden?: boolean }) {
  const line = i.t === "pen" || i.t === "shape";
  return (
    <div
      data-item={i.id}
      data-t={i.t}
      className="absolute top-0 left-0 select-none"
      style={{
        transform: `translate(${i.x}px, ${i.y}px)`,
        width: i.w,
        height: i.t === "note" || i.t === "text" ? undefined : i.h,
        minHeight: i.t === "note" ? i.h : undefined,
        pointerEvents: line ? "none" : undefined,
        visibility: hidden ? "hidden" : undefined,
      }}
    >
      <Content i={i} />
    </div>
  );
});
