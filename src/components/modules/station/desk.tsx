"use client";

import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef } from "react";
import { MoreHorizontal } from "lucide-react";
import type { StationBoard, StationFolder, StationPrefs } from "@/types/domain";
import { DESK_H, DESK_TILE, DESK_W, FOLDER_SIZE, SHEET_SIZE, boundsOf, deskSurface, isDark, isPad } from "@/lib/station/model";
import { cn } from "@/lib/utils";
import { BoardThumb } from "./board-thumb";
import { useCamera, type Box, type Camera } from "./use-camera";

export type DeskThing = { id: string; type: "folder"; folder: StationFolder; count: number } | { id: string; type: "board"; board: StationBoard };
export interface DeskHandle {
  /** middle of what is on the screen, in desk units */
  center: () => { x: number; y: number };
  /** the part of the desk on the screen */
  area: () => Box;
  fitAll: () => void;
  zoom: (f: number) => void;
}

const sizeOf = (t: DeskThing) => (t.type === "folder" ? FOLDER_SIZE : SHEET_SIZE);
const posOf = (t: DeskThing) => (t.type === "folder" ? t.folder : t.board);
const boxOf = (t: DeskThing): Box => ({ x: posOf(t).x, y: posOf(t).y, ...sizeOf(t) });
/** The objects take these places, so nothing new is put under them. */
export const DECOR_BOXES = { plant: { x: 40, y: 30, w: 250, h: 250 }, coffee: { x: DESK_W - 250, y: DESK_H - 260, w: 200, h: 200 } };

/** The desk always covers the whole view: its edges never show. */
const clampDesk = (c: Camera, v: { w: number; h: number }): Camera => {
  const k = Math.max(c.k, v.w / DESK_W, v.h / DESK_H);
  const s = k / c.k;
  const x = v.w / 2 - (v.w / 2 - c.x) * s;
  const y = v.h / 2 - (v.h / 2 - c.y) * s;
  return { k, x: Math.min(0, Math.max(v.w - DESK_W * k, x)), y: Math.min(0, Math.max(v.h - DESK_H * k, y)) };
};

type Op =
  | { k: "pan"; sx: number; sy: number; cam: Camera }
  | { k: "pinch"; d: number; mx: number; my: number; cam: Camera }
  | { k: "drag"; sx: number; sy: number; id: string; el: HTMLElement; x: number; y: number; moved: boolean; over: string | null };

/** The Studio desk seen from above: drag things around, drop a board on a folder to keep it there, tap to open. */
export function Desk({
  ref,
  things,
  prefs,
  dimmed,
  className,
  onOpen,
  onMenu,
  onPlace,
  onDrop,
}: {
  ref: React.Ref<DeskHandle>;
  things: DeskThing[];
  prefs: StationPrefs;
  /** things out of the filter */
  dimmed: Set<string>;
  className?: string;
  onOpen: (t: DeskThing) => void;
  onMenu: (t: DeskThing) => void;
  onPlace: (t: DeskThing, x: number, y: number) => void;
  onDrop: (boardId: string, folderId: string) => void;
}) {
  const { view, layer, get, set, zoomAt, zoomBy, toWorld, fit, center } = useCamera({ min: 0.1, max: 2, clamp: clampDesk });
  const op = useRef<Op | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const byId = useMemo(() => new Map(things.map((t) => [t.id, t])), [things]);
  // the last thing touched lies on top
  const sorted = useMemo(() => [...things].sort((a, b) => posOf(a).updatedAt.localeCompare(posOf(b).updatedAt)), [things]);

  const fitAll = useCallback(() => {
    const v = view.current;
    if (!v) return;
    const phone = v.clientWidth < 640;
    const b = boundsOf(things.map(boxOf));
    // on a phone things keep a size that can be read and touched; the rest is reached by moving the desk
    if (phone) {
      const k = 0.62;
      const at = b ?? { x: DESK_W / 2 - 300, y: DESK_H / 2 - 300, w: 600, h: 600 };
      const w = Math.min(at.w, v.clientWidth / k - 40);
      const h = Math.min(at.h, v.clientHeight / k - 40);
      return set({ k, x: v.clientWidth / 2 - (at.x + w / 2) * k, y: v.clientHeight / 2 - (at.y + h / 2) * k });
    }
    fit(b ? { x: b.x - 60, y: b.y - 60, w: b.w + 120, h: b.h + 120 } : null, { x: 20, top: 20, bottom: 20 }, 0.85);
    if (!b) set({ ...get(), x: v.clientWidth / 2 - (DESK_W / 2) * get().k, y: v.clientHeight / 2 - (DESK_H / 2) * get().k });
  }, [things, view, fit, set, get]);

  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current) return;
    placed.current = true;
    fitAll();
  }, [fitAll]);
  // turning the phone or opening the desk to full screen
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const ro = new ResizeObserver(() => set(get()));
    ro.observe(v);
    return () => ro.disconnect();
  }, [view, set, get]);

  useImperativeHandle(
    ref,
    () => ({
      center,
      area: () => {
        const v = view.current!;
        const r = v.getBoundingClientRect();
        const a = toWorld(r.left, r.top);
        return { x: a.x, y: a.y, w: r.width / get().k, h: r.height / get().k };
      },
      fitAll,
      zoom: zoomBy,
    }),
    [center, view, toWorld, get, fitAll, zoomBy],
  );

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const wheel = (e: WheelEvent) => {
      // the wheel alone scrolls the page, as everywhere else; with Ctrl (or a pinch on a trackpad) it zooms
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, get().k * Math.exp(-e.deltaY * 0.006));
    };
    v.addEventListener("wheel", wheel, { passive: false });
    return () => v.removeEventListener("wheel", wheel);
  }, [view, zoomAt, get]);

  const light = (id: string | null) => {
    layer.current?.querySelectorAll<HTMLElement>("[data-over]").forEach((el) => el.removeAttribute("data-over"));
    if (id) layer.current?.querySelector(`[data-thing="${id}"]`)?.setAttribute("data-over", "");
  };
  const release = (o: Extract<Op, { k: "drag" }>) => {
    o.el.style.removeProperty("z-index");
    o.el.removeAttribute("data-lift");
    light(null);
  };

  const down = (e: React.PointerEvent) => {
    const el = e.target as HTMLElement;
    if (e.button !== 0 || el.closest("[data-press]")) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    view.current?.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      const o = op.current;
      if (o?.k === "drag") {
        const t = byId.get(o.id);
        if (t) o.el.style.transform = `translate(${posOf(t).x}px, ${posOf(t).y}px)`;
        release(o);
      }
      const [a, b] = [...pointers.current.values()];
      op.current = { k: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cam: get() };
      return;
    }
    if (pointers.current.size > 2) return;
    const thing = el.closest<HTMLElement>("[data-thing]");
    const t = thing && byId.get(thing.dataset.thing!);
    op.current = t && thing ? { k: "drag", sx: e.clientX, sy: e.clientY, id: t.id, el: thing, x: posOf(t).x, y: posOf(t).y, moved: false, over: null } : { k: "pan", sx: e.clientX, sy: e.clientY, cam: get() };
  };

  const move = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const o = op.current;
    if (!o) return;
    if (o.k === "pan") return set({ ...o.cam, x: o.cam.x + e.clientX - o.sx, y: o.cam.y + e.clientY - o.sy });
    if (o.k === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!b) return;
      const r = view.current!.getBoundingClientRect();
      const k = Math.min(2, Math.max(0.1, (o.cam.k * Math.hypot(a.x - b.x, a.y - b.y)) / o.d));
      return set({ k, x: (a.x + b.x) / 2 - r.left - ((o.mx - r.left - o.cam.x) / o.cam.k) * k, y: (a.y + b.y) / 2 - r.top - ((o.my - r.top - o.cam.y) / o.cam.k) * k });
    }
    const t = byId.get(o.id);
    if (!t) return;
    const { k } = get();
    const dx = e.clientX - o.sx;
    const dy = e.clientY - o.sy;
    if (!o.moved) {
      if (Math.hypot(dx, dy) < 6) return;
      o.moved = true;
      o.el.style.zIndex = "50";
      o.el.setAttribute("data-lift", "");
    }
    const s = sizeOf(t);
    o.x = Math.round(Math.min(DESK_W - s.w - 8, Math.max(8, posOf(t).x + dx / k)));
    o.y = Math.round(Math.min(DESK_H - s.h - 8, Math.max(8, posOf(t).y + dy / k)));
    o.el.style.transform = `translate(${o.x}px, ${o.y}px)`;
    if (t.type === "board") {
      const p = toWorld(e.clientX, e.clientY);
      const over = sorted.findLast((f) => f.type === "folder" && p.x > f.folder.x && p.x < f.folder.x + FOLDER_SIZE.w && p.y > f.folder.y && p.y < f.folder.y + FOLDER_SIZE.h)?.id ?? null;
      if (over !== o.over) light(over);
      o.over = over;
    }
  };

  const up = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const o = op.current;
    if (!o) return;
    if (o.k === "pinch") {
      const rest = [...pointers.current.values()][0];
      op.current = rest ? { k: "pan", sx: rest.x, sy: rest.y, cam: get() } : null;
      return;
    }
    op.current = null;
    if (o.k !== "drag") return;
    const t = byId.get(o.id);
    release(o);
    if (!t) return;
    if (e.type === "pointercancel") o.el.style.transform = `translate(${posOf(t).x}px, ${posOf(t).y}px)`;
    else if (!o.moved) onOpen(t);
    else if (o.over) onDrop(t.id, o.over);
    else onPlace(t, o.x, o.y);
  };

  return (
    <div
      ref={view}
      data-testid="desk"
      role="group"
      aria-label="Escritorio"
      className={cn("relative cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing [-webkit-touch-callout:none]", className)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <div ref={layer} className="absolute top-0 left-0 origin-top-left" style={{ width: DESK_W, height: DESK_H }}>
        <div
          className="absolute inset-0"
          style={{ ...deskSurface(prefs), backgroundSize: DESK_TILE[prefs.material] ? `${DESK_TILE[prefs.material]}px` : "100% 100%" }}
        />
        {prefs.material === "leather" && (
          // the seam along the edge
          <div className="pointer-events-none absolute inset-[26px] rounded-[26px] border-[3px] border-dashed border-[rgb(255_240_220/0.5)] shadow-[0_0_0_5px_rgb(0_0_0/0.16),inset_0_0_0_5px_rgb(0_0_0/0.16)]" />
        )}
        {prefs.lamp && <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(1500px_1100px_at_32%_22%,rgb(255_236_196/0.42),rgb(255_226_170/0.10)_45%,transparent_65%),radial-gradient(2100px_1500px_at_38%_35%,transparent_55%,rgb(0_0_0/0.42))]" />}
        {prefs.plant && <Plant />}
        {prefs.coffee && <Coffee />}
        {sorted.map((t) => (
          <Thing key={t.id} t={t} dim={dimmed.has(t.id)} light={!isDark(prefs.color)} onOpen={onOpen} onMenu={onMenu} />
        ))}
      </div>
    </div>
  );
}

const Thing = memo(function Thing({ t, dim, light, onOpen, onMenu }: { t: DeskThing; dim: boolean; light: boolean; onOpen: (t: DeskThing) => void; onMenu: (t: DeskThing) => void }) {
  const p = posOf(t);
  const s = sizeOf(t);
  const name = t.type === "folder" ? t.folder.name : t.board.title;
  return (
    <div
      data-thing={t.id}
      className={cn("group/thing absolute top-0 left-0 transition-opacity duration-300", dim && "opacity-25")}
      style={{ transform: `translate(${p.x}px, ${p.y}px)`, width: s.w, height: s.h }}
    >
      <div
        role="button"
        tabIndex={0}
        aria-label={t.type === "folder" ? `Carpeta ${name}, ${countLabel(t.count)}` : `${isPad(t.board) ? "Bloc" : "Pizarra"} ${name}`}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onOpen(t);
        }}
        className="size-full cursor-pointer rounded-xl transition-[scale,filter] duration-200 outline-none group-hover/thing:scale-[1.02] group-data-[lift]/thing:scale-[1.06] group-data-[lift]/thing:drop-shadow-[0_26px_22px_rgb(0_0_0/0.4)] focus-visible:outline-4 focus-visible:outline-[#2f7bf6]"
      >
        {t.type === "folder" ? <FolderArt folder={t.folder} count={t.count} /> : <SheetArt board={t.board} light={light} />}
      </div>
      <button type="button" data-press aria-label={`Opciones de ${name}`} onClick={() => onMenu(t)} className={cn("absolute grid size-12 place-items-center rounded-full text-black/60 hover:bg-black/10 hover:text-black", t.type === "folder" ? "right-1.5 bottom-1.5" : "right-0 bottom-0")}>
        <MoreHorizontal className="size-6" />
      </button>
    </div>
  );
});

function FolderArt({ folder, count }: { folder: StationFolder; count: number }) {
  const c = folder.color;
  const dark = isDark(c);
  return (
    <div className="relative size-full drop-shadow-[0_12px_12px_rgb(0_0_0/0.34)]">
      {/* back, with its tab */}
      <div className="absolute top-0 left-0 h-12 w-[46%] rounded-t-[14px]" style={{ background: `color-mix(in srgb, ${c} 74%, black)` }} />
      <div className="absolute inset-x-0 top-[18px] bottom-0 rounded-[14px]" style={{ background: `color-mix(in srgb, ${c} 74%, black)` }} />
      {/* sheets: as many as it has, up to three */}
      {Array.from({ length: Math.min(3, count) }, (_, n) => (
        <div key={n} className="absolute inset-x-3 h-24 rounded-md bg-[#fdfdfb] shadow-[0_1px_3px_rgb(0_0_0/0.35)]" style={{ top: 26 + n * 7, rotate: `${[-1.6, 1.1, -0.4][n]}deg` }} />
      ))}
      <div
        className="absolute inset-x-0 bottom-0 flex flex-col justify-end rounded-[14px] p-4 transition-transform duration-200 group-data-[over]/thing:-translate-y-1 group-data-[over]/thing:scale-x-[1.03]"
        style={{ top: count ? 56 : 34, background: `linear-gradient(170deg, color-mix(in srgb, ${c} 82%, white), ${c} 45%, color-mix(in srgb, ${c} 88%, black))`, boxShadow: "inset 0 1.5px 0 rgb(255 255 255 / 0.55)", color: dark ? "#fff" : "#1b1b1f" }}
      >
        <span className="line-clamp-2 pr-8 font-display text-[21px] leading-[1.12] font-semibold tracking-tight">{folder.name}</span>
        <span className="mt-0.5 text-[15px] opacity-75">{countLabel(count)}</span>
      </div>
    </div>
  );
}

const countLabel = (n: number) => (n === 1 ? "1 elemento" : `${n} elementos`);

/** A notepad with its spiral on top. */
function PadArt({ board, light }: { board: StationBoard; light: boolean }) {
  return (
    <div className={cn("relative flex size-full flex-col overflow-hidden rounded-[8px]", light ? "shadow-[0_10px_20px_-6px_rgb(0_0_0/0.35),0_1px_3px_rgb(0_0_0/0.3)]" : "shadow-[0_12px_22px_-6px_rgb(0_0_0/0.6),0_1px_3px_rgb(0_0_0/0.4)]")}>
      <div className="flex h-[26px] shrink-0 items-center justify-evenly bg-[#2b303b]">
        {Array.from({ length: 9 }, (_, n) => (
          <span key={n} className="h-[18px] w-[5px] rounded-full bg-gradient-to-r from-[#8c94a3] via-white to-[#7b8392]" />
        ))}
      </div>
      <BoardThumb board={board} className="min-h-0 w-full flex-1" />
      <span className="line-clamp-2 flex h-12 shrink-0 items-center border-t border-black/10 bg-[#fdfdfb] pr-10 pl-3 text-[16px] leading-tight font-semibold text-[#1b1b1f]">{board.title}</span>
    </div>
  );
}

function SheetArt({ board, light }: { board: StationBoard; light: boolean }) {
  if (isPad(board)) return <PadArt board={board} light={light} />;
  return (
    <div className={cn("flex size-full flex-col rounded-[6px] bg-[#fdfdfb] p-2 text-[#1b1b1f]", light ? "shadow-[0_10px_20px_-6px_rgb(0_0_0/0.35),0_1px_3px_rgb(0_0_0/0.3)]" : "shadow-[0_12px_22px_-6px_rgb(0_0_0/0.6),0_1px_3px_rgb(0_0_0/0.4)]")}>
      <BoardThumb board={board} className="min-h-0 w-full flex-1 rounded-[4px] border border-black/8" />
      <span className="line-clamp-2 flex h-12 shrink-0 items-center pr-10 pl-1 text-[16px] leading-tight font-semibold">{board.title}</span>
    </div>
  );
}

function Plant() {
  return (
    <svg viewBox="0 0 250 250" className="pointer-events-none absolute drop-shadow-[0_18px_16px_rgb(0_0_0/0.4)]" style={{ left: DECOR_BOXES.plant.x, top: DECOR_BOXES.plant.y, width: 250 }} aria-hidden>
      <defs>
        <radialGradient id="pot" cx=".4" cy=".35">
          <stop stopColor="#f3efe8" />
          <stop offset="1" stopColor="#b9b1a4" />
        </radialGradient>
        <linearGradient id="leaf" x1="0" x2="1">
          <stop stopColor="#2f6b46" />
          <stop offset=".5" stopColor="#4f9a68" />
          <stop offset="1" stopColor="#2b5f3f" />
        </linearGradient>
      </defs>
      <circle cx="125" cy="125" r="62" fill="url(#pot)" />
      <circle cx="125" cy="125" r="50" fill="#3b2c22" />
      {Array.from({ length: 13 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 137.5} 125 125) translate(125 125) scale(${1 - i * 0.045})`}>
          <path d="M0 0C-26 -34 -24 -84 0 -112C24 -84 26 -34 0 0Z" fill="url(#leaf)" stroke="#234d34" strokeWidth="1.2" />
          <path d="M0 -4V-104" stroke="#a9d8b5" strokeWidth="1.4" opacity=".55" />
        </g>
      ))}
    </svg>
  );
}

function Coffee() {
  return (
    <svg viewBox="0 0 200 200" className="pointer-events-none absolute drop-shadow-[0_14px_12px_rgb(0_0_0/0.4)]" style={{ left: DECOR_BOXES.coffee.x, top: DECOR_BOXES.coffee.y, width: 200 }} aria-hidden>
      <defs>
        <radialGradient id="dish" cx=".38" cy=".32">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#d3d6dc" />
        </radialGradient>
        <radialGradient id="brew" cx=".42" cy=".38">
          <stop stopColor="#8a5a34" />
          <stop offset=".75" stopColor="#4a2b17" />
          <stop offset="1" stopColor="#2c180c" />
        </radialGradient>
      </defs>
      <circle cx="100" cy="100" r="94" fill="url(#dish)" />
      <circle cx="100" cy="100" r="70" fill="none" stroke="#b9bdc6" strokeWidth="2" />
      <rect x="146" y="88" width="44" height="24" rx="12" fill="#f2f3f6" stroke="#c3c7cf" strokeWidth="2" transform="rotate(32 100 100)" />
      <circle cx="100" cy="100" r="55" fill="#f7f8fa" stroke="#c9cdd5" strokeWidth="2" />
      <circle cx="100" cy="100" r="46" fill="url(#brew)" />
      <path d="M72 92C80 76 102 72 116 82" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
