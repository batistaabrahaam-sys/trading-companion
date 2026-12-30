"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowUpRight,
  Bold,
  BringToFront,
  Circle,
  Copy,
  Diamond,
  Eraser,
  Hand,
  Highlighter,
  ImagePlus,
  Italic,
  Link2,
  Minus,
  MousePointer2,
  PaintBucket,
  Pencil,
  Plus,
  Presentation,
  Redo2,
  Scan,
  SendToBack,
  Shapes,
  Square,
  Stamp,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import type { BoardItem, BoardMark, BoardNoteItem, BoardShape, BoardShapeItem, BoardTextItem, StationBoard } from "@/types/domain";
import { alive, useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { dayKey } from "@/lib/time";
import {
  BOARD_COLORS,
  BOARD_LIMIT,
  FONTS,
  INKS,
  MARKS,
  PAPERS,
  PATTERNS,
  STATION_LIMIT,
  asUrl,
  boundsOf,
  encodePts,
  fontCss,
  hostOf,
  inkOn,
  isDark,
  newItemId,
  pathOf,
  simplify,
  weigh,
  youtubeId,
  type Pt,
} from "@/lib/station/model";
import { addImage } from "@/lib/station/images";
import { Button } from "@/components/ui/button";
import { EmptyState, PageSkeleton } from "@/components/ui/panel";
import { cn } from "@/lib/utils";
import { ItemView, MARK_ICON, NOTE_PAD, textCss } from "./board-item";
import { useCamera, type Box, type Camera } from "./use-camera";

type Tool = "select" | "hand" | "note" | "text" | "pen" | "hl" | "erase" | "shape" | "mark";
type Panel = "shape" | "mark" | "link" | "bg" | "color" | "paper" | "font" | null;
type Written = BoardNoteItem | BoardTextItem;
const isWritten = (i: BoardItem | undefined): i is Written => i?.t === "note" || i?.t === "text";
/** `Omit` that keeps the kinds of item apart */
type Fresh<T = BoardItem> = T extends BoardItem ? Omit<T, "id" | "at"> : never;
type Patch = Partial<Omit<Written, "t">> & { width?: number; fill?: boolean };

type Op =
  | { k: "pan"; sx: number; sy: number; cam: Camera; tap: string | null }
  | { k: "pinch"; d: number; mx: number; my: number; cam: Camera }
  | { k: "move"; sx: number; sy: number; ids: string[]; dx: number; dy: number; again: boolean; moved: boolean }
  | { k: "resize"; sx: number; sy: number; item: BoardItem; next: BoardItem | null }
  | { k: "marquee"; x: number; y: number; box: Box | null; keep: string[] }
  | { k: "draw"; pts: Pt[] }
  | { k: "shape"; x: number; y: number; next: Fresh<BoardShapeItem> | null }
  | { k: "erase"; ids: Set<string> }
  | { k: "place" };

const SHAPES: { id: BoardShape; label: string; icon: React.ReactNode }[] = [
  { id: "rect", label: "Rectángulo", icon: <Square /> },
  { id: "ellipse", label: "Círculo", icon: <Circle /> },
  { id: "diamond", label: "Rombo", icon: <Diamond /> },
  { id: "line", label: "Línea", icon: <Minus /> },
  { id: "arrow", label: "Flecha", icon: <ArrowUpRight /> },
];
const WIDTHS = [2, 4, 8, 14];
const PAD = { x: 28, top: 92, bottom: 150 };
/** What was copied inside a board; the system clipboard only gets its text. */
let clip: { text: string; items: BoardItem[] } | null = null;

export function BoardEditor({ id, back }: { id: string; back: string }) {
  const hydrated = useHydrated();
  const board = useAppStore((s) => s.stationBoards[id]);
  if (!hydrated) return <PageSkeleton />;
  if (!board || board.deletedAt)
    return (
      <EmptyState
        icon={<Presentation />}
        title="Pizarra no encontrada"
        description="Puede que se haya eliminado o que todavía no se haya sincronizado en este dispositivo."
        action={
          <Button asChild variant="primary">
            <Link href="/app/station">Volver a Station</Link>
          </Button>
        }
      />
    );
  // out of the page: while its entrance animation runs, "fixed" would measure against the page and not the screen
  return createPortal(<Canvas key={id} board={board} back={back} />, document.body);
}

function Canvas({ board, back }: { board: StationBoard; back: string }) {
  const { id, background: bg } = board;
  const update = useAppStore.getState().update;

  /* ------------------------------- content ------------------------------- */
  const [items, setItems] = useState(board.items);
  const live = useRef(board.items);
  const saved = useRef(board.items);
  const undo = useRef<BoardItem[][]>([]);
  const redo = useRef<BoardItem[][]>([]);
  const [steps, setSteps] = useState({ undo: 0, redo: 0 });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (saved.current === live.current) return;
    saved.current = live.current;
    update("stationBoards", id, { items: live.current });
  }, [id, update]);

  const show = useCallback(
    (next: BoardItem[]) => {
      live.current = next;
      setItems(next);
      setSteps({ undo: undo.current.length, redo: redo.current.length });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(save, 700);
    },
    [save],
  );
  const commit = useCallback(
    (next: BoardItem[]) => {
      if (next === live.current) return;
      undo.current = [...undo.current.slice(-79), live.current];
      redo.current = [];
      show(next);
    },
    [show],
  );

  useEffect(() => {
    const hide = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", save);
    // the same board edited on another device: take it, unless there is something here not saved yet
    const unsub = useAppStore.subscribe((s) => {
      const remote = s.stationBoards[id]?.items;
      if (!remote || remote === saved.current || saved.current !== live.current) return;
      saved.current = live.current = remote;
      undo.current = [];
      redo.current = [];
      setItems(remote);
      setSteps({ undo: 0, redo: 0 });
    });
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", save);
      unsub();
      save();
    };
  }, [id, save]);

  /** Room for `extra` more characters, in this board and in all of Station. */
  const room = useCallback(
    (extra: number) => {
      const mine = weigh(live.current) + extra;
      const others = alive(useAppStore.getState().stationBoards).reduce((a, b) => (b.id === id ? a : a + weigh(b.items)), 0);
      if (mine <= BOARD_LIMIT && mine + others <= STATION_LIMIT) return true;
      toast.error(mine > BOARD_LIMIT ? "Esta pizarra está llena" : "Station está lleno", { description: mine > BOARD_LIMIT ? "Sigue en una pizarra nueva." : "Elimina alguna pizarra que ya no uses." });
      return false;
    },
    [id],
  );

  /* -------------------------------- state -------------------------------- */
  const [tool, setTool] = useState<Tool>("select");
  const [sel, setSel] = useState<string[]>([]);
  const [panel, setPanel] = useState<Panel>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [draft, setDraft] = useState<BoardItem | null>(null);
  const [ink, setInk] = useState(inkOn(bg.color));
  const [marker, setMarker] = useState("#e5b800");
  const [width, setWidth] = useState(4);
  const [shape, setShape] = useState<BoardShape>("rect");
  const [mark, setMark] = useState<BoardMark>("pin");
  const [paper, setPaper] = useState(PAPERS[0]);
  const [space, setSpace] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const livePath = useRef<SVGPathElement>(null);
  const marquee = useRef<HTMLDivElement>(null);
  const selBox = useRef<HTMLDivElement>(null);
  const op = useRef<Op | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const root = useRef<HTMLDivElement>(null);

  const pattern = bg.pattern;
  const onMove = useCallback(
    (c: Camera) => {
      const v = root.current;
      if (!v) return;
      let step = 26 * c.k;
      while (step < 15) step *= 2;
      v.style.setProperty("--step", `${step}px`);
      v.style.backgroundPosition = pattern === "dots" ? `${c.x - step / 2}px ${c.y - step / 2}px` : `${c.x}px ${c.y}px`;
    },
    [pattern],
  );
  const camera = useCamera({ min: 0.08, max: 5, onMove });
  const { view, layer, get: getCam, zoom, zoomAt, zoomBy, toWorld, fit, center } = camera;
  const setCam = camera.set;

  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current) return onMove(getCam());
    placed.current = true;
    fit(boundsOf(live.current), PAD, 1);
  }, [fit, onMove, getCam]);

  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const chosen = useMemo(() => sel.map((s) => byId.get(s)).filter((i): i is BoardItem => !!i), [sel, byId]);
  const box = useMemo(() => boundsOf(chosen), [chosen]);
  const editing = edit ? byId.get(edit) : undefined;

  /* ------------------------------- actions ------------------------------- */
  const add = useCallback(
    (list: Fresh[], keepTool = false) => {
      const at = dayKey(new Date(), useAppStore.getState().settings.timezone);
      const fresh = list.map((i) => ({ ...i, id: newItemId(), at }) as BoardItem);
      if (!room(JSON.stringify(fresh).length)) return [];
      commit([...live.current, ...fresh]);
      if (!keepTool) {
        setTool("select");
        setSel(fresh.map((i) => i.id));
      }
      return fresh;
    },
    [commit, room],
  );

  const patch = (p: Patch) => {
    flushSync(() => commit(live.current.map((i) => (sel.includes(i.id) ? ({ ...i, ...p } as BoardItem) : i))));
    // another size or typeface takes another height
    if (!("size" in p || "font" in p || "bold" in p) || edit) return;
    show(
      live.current.map((i) => {
        const el = sel.includes(i.id) && isWritten(i) ? layer.current?.querySelector<HTMLElement>(`[data-item="${i.id}"]`) : null;
        return el && isWritten(i) && el.offsetHeight !== i.h ? { ...i, h: Math.max(i.t === "note" ? i.h : 0, el.offsetHeight) } : i;
      }),
    );
  };
  const drop = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      commit(live.current.filter((i) => !ids.includes(i.id)));
      setSel([]);
    },
    [commit],
  );
  const copyOf = useCallback(
    (list: BoardItem[], dx: number, dy: number) =>
      add(
        list.map(({ id: _id, at: _at, ...rest }) => {
          void _id;
          void _at;
          return { ...rest, x: rest.x + dx, y: rest.y + dy } as Fresh;
        }),
      ),
    [add],
  );
  const order = (front: boolean) => {
    const mine = live.current.filter((i) => sel.includes(i.id));
    const rest = live.current.filter((i) => !sel.includes(i.id));
    commit(front ? [...rest, ...mine] : [...mine, ...rest]);
  };
  const step = useCallback(
    (from: typeof undo, to: typeof undo) => {
      const prev = from.current.at(-1);
      if (!prev) return;
      from.current = from.current.slice(0, -1);
      to.current = [...to.current, live.current];
      setSel([]);
      show(prev);
    },
    [show],
  );

  const startEdit = useCallback(
    (itemId: string) => {
      const i = live.current.find((x) => x.id === itemId);
      if (!isWritten(i)) return;
      // on a phone the keyboard covers the lower half: bring the note up
      if (window.matchMedia("(pointer: coarse)").matches) {
        const c = getCam();
        const top = i.y * c.k + c.y;
        if (top > window.innerHeight * 0.3 || top < 80) setCam({ ...c, y: 110 - i.y * c.k });
      }
      // in the same tap, or iOS does not open the keyboard
      flushSync(() => {
        setSel([itemId]);
        setPanel(null);
        setEdit(itemId);
      });
      const el = area.current;
      el?.focus({ preventScroll: true });
      el?.setSelectionRange(el.value.length, el.value.length);
    },
    [getCam, setCam],
  );
  const finishEdit = useCallback(() => {
    const el = area.current;
    const i = live.current.find((x) => x.id === edit);
    if (!edit) return;
    const h = mirror.current?.offsetHeight ?? 0;
    setEdit(null);
    if (!el || !isWritten(i)) return;
    const text = el.value.slice(0, 8000).trimEnd();
    if (!text && i.t === "text") return drop([i.id]);
    if (text === i.text) return;
    if (text.length > i.text.length && !room(text.length - i.text.length)) return;
    commit(live.current.map((x) => (x.id === i.id ? ({ ...x, text, h: Math.max(i.t === "note" ? i.h : 0, h), at: dayKey(new Date(), useAppStore.getState().settings.timezone) } as BoardItem) : x)));
  }, [edit, commit, drop, room]);

  const addNote = (x: number, y: number) => {
    const [n] = add([{ t: "note", x: Math.round(x - 110), y: Math.round(y - 60), w: 220, h: 160, text: "", paper, color: "#1f2430", font: "sans", size: 18 }]);
    if (n) startEdit(n.id);
  };
  const addText = (x: number, y: number) => {
    const [n] = add([{ t: "text", x: Math.round(x), y: Math.round(y - 18), w: 300, h: 40, text: "", color: inkOn(bg.color), font: "display", size: 26 }]);
    if (n) startEdit(n.id);
  };
  const addUrl = useCallback(
    (raw: string): boolean => {
      const url = asUrl(raw);
      if (!url) return false;
      const c = center();
      const yt = youtubeId(url);
      if (yt) add([{ t: "video", yt, x: Math.round(c.x - 200), y: Math.round(c.y - 126), w: 400, h: 253 }]);
      else {
        const last = decodeURIComponentSafe(new URL(url).pathname.split("/").filter(Boolean).pop() ?? "").replace(/\.\w{2,5}$/, "").replace(/[-_+]+/g, " ").trim();
        add([{ t: "link", url, title: (last.length > 3 && !/^\d+$/.test(last) ? last[0].toUpperCase() + last.slice(1) : hostOf(url)).slice(0, 90), x: Math.round(c.x - 160), y: Math.round(c.y - 42), w: 320, h: 84 }]);
      }
      return true;
    },
    [add, center],
  );
  const addFiles = useCallback(
    async (files: File[]) => {
      const pics = files.filter((f) => f.type.startsWith("image/") || /\.(heic|jpe?g|png|webp|gif)$/i.test(f.name)).slice(0, 12);
      if (!pics.length) return;
      const c = center();
      const out: Fresh[] = [];
      for (const f of pics) {
        const img = await addImage(f).catch(() => null);
        if (!img) {
          toast.error(`No se pudo abrir ${f.name || "la imagen"}`);
          continue;
        }
        const w = Math.min(360, img.width);
        const h = Math.round((w * img.height) / img.width);
        const n = out.length;
        out.push({ t: "image", img: img.id, name: f.name.slice(0, 80), x: Math.round(c.x - w / 2 + n * 28), y: Math.round(c.y - h / 2 + n * 28), w, h });
      }
      if (out.length) add(out);
    },
    [add, center],
  );

  /* ------------------------------- pointer ------------------------------- */
  const shift = (ids: string[], dx: number, dy: number) => {
    for (const x of ids) {
      const i = live.current.find((v) => v.id === x);
      const el = layer.current?.querySelector<HTMLElement>(`[data-item="${x}"]`);
      if (i && el) el.style.transform = `translate(${i.x + dx}px, ${i.y + dy}px)`;
    }
    if (selBox.current) selBox.current.style.translate = `${dx}px ${dy}px`;
  };
  const eraseAt = (x: number, y: number, ids: Set<string>) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const hit = el.closest<HTMLElement>('[data-item][data-t="pen"], [data-item][data-t="shape"]');
      if (hit && layer.current?.contains(hit)) {
        ids.add(hit.dataset.item!);
        hit.style.opacity = "0.15";
      }
    }
  };
  /** Leaves what was being done half way, without keeping it. */
  const cancelOp = () => {
    const o = op.current;
    op.current = null;
    if (!o) return;
    if (o.k === "move") shift(o.ids, 0, 0);
    if (o.k === "erase") for (const x of o.ids) layer.current?.querySelector<HTMLElement>(`[data-item="${x}"]`)?.style.removeProperty("opacity");
    livePath.current?.setAttribute("d", "");
    if (marquee.current) marquee.current.style.display = "none";
    setDraft(null);
  };

  const down = (e: React.PointerEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest("[data-ui]") || (e.button !== 0 && e.button !== 1)) return;
    if (tool === "select" && !space && el.closest("[data-press]")) return;
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur();
    if (edit) finishEdit();
    setPanel(null);
    view.current?.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      cancelOp();
      const [a, b] = [...pointers.current.values()];
      op.current = { k: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, cam: getCam() };
      return;
    }
    if (pointers.current.size > 2) return;
    const p = toWorld(e.clientX, e.clientY);
    const pan = (tap: string | null) => (op.current = { k: "pan", sx: e.clientX, sy: e.clientY, cam: getCam(), tap });
    if (tool === "hand" || space || e.button === 1) return void pan(null);
    if (tool === "pen" || tool === "hl") return void (op.current = { k: "draw", pts: [[p.x, p.y]] });
    if (tool === "erase") {
      const ids = new Set<string>();
      eraseAt(e.clientX, e.clientY, ids);
      return void (op.current = { k: "erase", ids });
    }
    if (tool === "shape") return void (op.current = { k: "shape", x: p.x, y: p.y, next: null });
    if (tool !== "select") return void (op.current = { k: "place" });
    const corner = el.closest("[data-corner]");
    if (corner && chosen.length === 1) return void (op.current = { k: "resize", sx: e.clientX, sy: e.clientY, item: chosen[0], next: null });
    const hit = el.closest<HTMLElement>("[data-item]")?.dataset.item ?? null;
    const has = !!hit && sel.includes(hit);
    // with a finger, only what is already selected moves: the rest of the board is for travelling
    if (e.pointerType === "touch" && !has) return void pan(hit ?? "");
    if (hit) {
      let ids = sel;
      if (e.shiftKey) ids = has ? sel.filter((x) => x !== hit) : [...sel, hit];
      else if (!has) ids = [hit];
      if (ids !== sel) setSel(ids);
      return void (op.current = { k: "move", sx: e.clientX, sy: e.clientY, ids, dx: 0, dy: 0, again: has && sel.length === 1 && !e.shiftKey, moved: false });
    }
    op.current = { k: "marquee", x: p.x, y: p.y, box: null, keep: e.shiftKey ? sel : [] };
    if (!e.shiftKey) setSel([]);
  };

  const move = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const o = op.current;
    if (!o) return;
    const c = getCam();
    if (o.k === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!b) return;
      const r = view.current!.getBoundingClientRect();
      const k = Math.min(5, Math.max(0.08, (o.cam.k * Math.hypot(a.x - b.x, a.y - b.y)) / o.d));
      const mx = (a.x + b.x) / 2 - r.left;
      const my = (a.y + b.y) / 2 - r.top;
      setCam({ k, x: mx - ((o.mx - r.left - o.cam.x) / o.cam.k) * k, y: my - ((o.my - r.top - o.cam.y) / o.cam.k) * k });
      return;
    }
    if (o.k === "pan") {
      const dx = e.clientX - o.sx;
      const dy = e.clientY - o.sy;
      if (o.tap !== null && Math.hypot(dx, dy) < 8) return;
      o.tap = null;
      return setCam({ ...o.cam, x: o.cam.x + dx, y: o.cam.y + dy });
    }
    if (o.k === "draw") {
      const evs = e.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const v of evs.length ? evs : [e.nativeEvent]) {
        const p = toWorld(v.clientX, v.clientY);
        const last = o.pts[o.pts.length - 1];
        if (Math.hypot(p.x - last[0], p.y - last[1]) * c.k >= 1.2) o.pts.push([p.x, p.y]);
      }
      livePath.current?.setAttribute("d", pathOf(o.pts));
      return;
    }
    if (o.k === "erase") return eraseAt(e.clientX, e.clientY, o.ids);
    if (o.k === "move") {
      const dx = (e.clientX - o.sx) / c.k;
      const dy = (e.clientY - o.sy) / c.k;
      if (!o.moved && Math.hypot(dx, dy) * c.k < 4) return;
      o.moved = true;
      o.dx = Math.round(dx);
      o.dy = Math.round(dy);
      return shift(o.ids, o.dx, o.dy);
    }
    if (o.k === "resize") {
      const i = o.item;
      const dx = (e.clientX - o.sx) / c.k;
      const dy = (e.clientY - o.sy) / c.k;
      const min = i.t === "mark" ? 24 : i.t === "pen" || i.t === "shape" ? 6 : i.t === "text" ? 60 : 110;
      let w = Math.max(min, i.w + dx);
      let h = i.h;
      if (i.t === "image" || i.t === "mark" || i.t === "video") {
        w = Math.max(min, Math.max(i.w + dx, ((i.h + dy) * i.w) / i.h));
        h = (w * i.h) / i.w;
      } else if (i.t !== "text" && i.t !== "link") h = Math.max(i.t === "note" ? 80 : 0, i.h + dy);
      o.next = { ...i, w: Math.round(w), h: Math.round(h) };
      return setDraft(o.next);
    }
    const p = toWorld(e.clientX, e.clientY);
    if (o.k === "shape") {
      let dx = p.x - o.x;
      let dy = p.y - o.y;
      if (e.shiftKey && shape !== "line" && shape !== "arrow") {
        const m = Math.max(Math.abs(dx), Math.abs(dy));
        dx = Math.sign(dx || 1) * m;
        dy = Math.sign(dy || 1) * m;
      } else if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      o.next = { t: "shape", shape, color: ink, width, x: Math.round(Math.min(o.x, o.x + dx)), y: Math.round(Math.min(o.y, o.y + dy)), w: Math.round(Math.abs(dx)), h: Math.round(Math.abs(dy)), fx: dx < 0, fy: dy < 0 };
      return setDraft({ ...o.next, id: "draft", at: "" });
    }
    if (o.k === "marquee") {
      o.box = { x: Math.min(o.x, p.x), y: Math.min(o.y, p.y), w: Math.abs(p.x - o.x), h: Math.abs(p.y - o.y) };
      const m = marquee.current;
      if (m) Object.assign(m.style, { display: "block", transform: `translate(${o.box.x}px, ${o.box.y}px)`, width: `${o.box.w}px`, height: `${o.box.h}px` });
    }
  };

  const up = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId)) return;
    const o = op.current;
    if (!o) return;
    if (o.k === "pinch") {
      const rest = [...pointers.current.values()][0];
      // one finger left: it goes on moving the board
      op.current = rest ? { k: "pan", sx: rest.x, sy: rest.y, cam: getCam(), tap: null } : null;
      return;
    }
    op.current = null;
    if (e.type === "pointercancel") {
      op.current = o;
      return cancelOp();
    }
    const p = toWorld(e.clientX, e.clientY);
    switch (o.k) {
      case "pan":
        if (o.tap !== null) setSel(o.tap ? [o.tap] : []);
        return;
      case "draw": {
        livePath.current?.setAttribute("d", "");
        const hl = tool === "hl";
        const pts = simplify(o.pts, 0.55 / getCam().k);
        const b = boundsOf(pts.map(([x, y]) => ({ x, y, w: 0, h: 0 })))!;
        const w = Math.max(1, Math.round(b.w * 10) / 10);
        const h = Math.max(1, Math.round(b.h * 10) / 10);
        add([{ t: "pen", x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, w, h, ow: w, oh: h, color: hl ? marker : ink, width: hl ? width * 5 : width, d: encodePts(pts.map(([x, y]) => [x - b.x, y - b.y])), ...(hl ? { hl: true } : {}) }], true);
        return;
      }
      case "erase":
        if (o.ids.size) commit(live.current.filter((i) => !o.ids.has(i.id)));
        return;
      case "move": {
        if (!o.moved) {
          const one = live.current.find((i) => i.id === o.ids[0]);
          if (o.again && isWritten(one)) startEdit(one.id);
          return;
        }
        commit(live.current.map((i) => (o.ids.includes(i.id) ? { ...i, x: i.x + o.dx, y: i.y + o.dy } : i)));
        if (selBox.current) selBox.current.style.translate = "";
        return;
      }
      case "resize": {
        const next = o.next;
        if (!next) return;
        // the height of a text is the one it takes with the new width
        const el = isWritten(next) ? layer.current?.querySelector<HTMLElement>(`[data-item="${next.id}"]`) : null;
        const h = el ? Math.max(next.t === "note" ? next.h : 0, el.offsetHeight) : next.h;
        setDraft(null);
        commit(live.current.map((i) => (i.id === next.id ? ({ ...next, h } as BoardItem) : i)));
        return;
      }
      case "marquee": {
        if (marquee.current) marquee.current.style.display = "none";
        const m = o.box;
        if (!m || m.w + m.h < 6) return;
        const inside = live.current.filter((i) => i.x < m.x + m.w && i.x + i.w > m.x && i.y < m.y + m.h && i.y + i.h > m.y).map((i) => i.id);
        setSel([...new Set([...o.keep, ...inside])]);
        return;
      }
      case "shape":
        setDraft(null);
        if (o.next && o.next.w + o.next.h > 8) add([o.next]);
        else add([{ t: "shape", shape, color: ink, width, x: Math.round(o.x - 80), y: Math.round(o.y - 50), w: 160, h: shape === "line" ? 0 : 100 }]);
        return;
      case "place":
        if (tool === "note") addNote(p.x, p.y);
        else if (tool === "text") addText(p.x, p.y);
        else if (tool === "mark") add([{ t: "mark", mark, color: MARKS.find((m) => m.id === mark)!.color, x: Math.round(p.x - 24), y: Math.round(p.y - 24), w: 48, h: 48 }], true);
        return;
    }
  };

  /* ------------------------------- keyboard ------------------------------ */
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const wheel = (e: WheelEvent) => {
      if ((e.target as HTMLElement).closest("[data-ui]")) return;
      e.preventDefault();
      const f = e.deltaMode === 1 ? 18 : 1;
      if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, getCam().k * Math.exp(-e.deltaY * f * 0.006));
      else setCam({ ...getCam(), x: getCam().x - (e.shiftKey ? e.deltaY : e.deltaX) * f, y: getCam().y - (e.shiftKey ? 0 : e.deltaY) * f });
    };
    v.addEventListener("wheel", wheel, { passive: false });
    return () => v.removeEventListener("wheel", wheel);
  }, [view, zoomAt, setCam, getCam]);

  useEffect(() => {
    const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target)) {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const run = (fn: () => void) => {
        e.preventDefault();
        fn();
      };
      if (mod && key === "z") return run(() => (e.shiftKey ? step(redo, undo) : step(undo, redo)));
      if (mod && key === "y") return run(() => step(redo, undo));
      if (mod && key === "a") return run(() => setSel(live.current.map((i) => i.id)));
      if (mod && key === "d") return run(() => copyOf(live.current.filter((i) => sel.includes(i.id)), 24, 24));
      if (mod) return;
      if (key === "delete" || key === "backspace") return run(() => drop(sel));
      if (key === "escape") {
        setSel([]);
        setPanel(null);
        setTool("select");
        return;
      }
      if (key === " ") {
        // a focused button keeps its own space bar
        if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
        return run(() => setSpace(true));
      }
      if (key.startsWith("arrow") && sel.length) {
        const n = e.shiftKey ? 10 : 1;
        const dx = key === "arrowleft" ? -n : key === "arrowright" ? n : 0;
        const dy = key === "arrowup" ? -n : key === "arrowdown" ? n : 0;
        return run(() => commit(live.current.map((i) => (sel.includes(i.id) ? { ...i, x: i.x + dx, y: i.y + dy } : i))));
      }
      if (key === "enter" && sel.length === 1) return run(() => startEdit(sel[0]));
      const t = ({ v: "select", h: "hand", n: "note", t: "text", p: "pen", m: "hl", e: "erase", s: "shape" } as Record<string, Tool>)[key];
      if (t) setTool(t);
    };
    const offKey = (e: KeyboardEvent) => e.key === " " && setSpace(false);
    const onCopy = (e: ClipboardEvent) => {
      if (typing(e.target) || !sel.length || !e.clipboardData) return;
      const list = live.current.filter((i) => sel.includes(i.id));
      const text = list.map((i) => (isWritten(i) ? i.text : i.t === "link" ? i.url : "")).filter(Boolean).join("\n") || "Pizarra";
      clip = { text, items: list };
      e.clipboardData.setData("text/plain", text);
      e.preventDefault();
      if (e.type === "cut") drop(sel);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e.target) || !e.clipboardData) return;
      const files = [...e.clipboardData.files];
      const text = e.clipboardData.getData("text/plain");
      e.preventDefault();
      if (files.length) return void addFiles(files);
      if (clip && clip.text === text) return void copyOf(clip.items, 32, 32);
      if (!text.trim() || addUrl(text)) return;
      const c = center();
      add([{ t: "note", x: Math.round(c.x - 130), y: Math.round(c.y - 80), w: 260, h: 160, text: text.trim().slice(0, 8000), paper: PAPERS[0], color: "#1f2430", font: "sans", size: 18 }]);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", offKey);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCopy);
    document.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", offKey);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCopy);
      document.removeEventListener("paste", onPaste);
    };
  }, [sel, step, copyOf, drop, commit, startEdit, addFiles, addUrl, add, center]);

  /* --------------------------------- view -------------------------------- */
  const dark = isDark(bg.color);
  const line = dark ? "rgb(255 255 255 / 0.13)" : "rgb(20 30 50 / 0.13)";
  const pick = (t: Tool, p: Panel = null) => {
    if (edit) finishEdit();
    setTool(t);
    setSel([]);
    setPanel(p === panel && t === tool ? null : p);
  };
  const first = chosen[0];
  const written = chosen.filter(isWritten);
  const allWritten = chosen.length > 0 && written.length === chosen.length;
  const inked = chosen.filter((i) => "color" in i);
  const drawn = chosen.filter((i) => i.t === "pen" || i.t === "shape");
  const drawing = tool === "pen" || tool === "hl" || tool === "shape";
  const cursor = space || tool === "hand" ? "cursor-grab active:cursor-grabbing" : tool === "select" ? "cursor-default" : tool === "text" ? "cursor-text" : "cursor-crosshair";

  return (
    <div
      ref={root}
      data-testid="board"
      className="fixed inset-0 z-[55] overflow-hidden overscroll-none"
      style={{
        backgroundColor: bg.color,
        backgroundSize: "var(--step) var(--step)",
        backgroundImage: { plain: "none", dots: `radial-gradient(circle, ${dark ? "rgb(255 255 255 / 0.24)" : "rgb(20 30 50 / 0.24)"} 1.2px, transparent 1.6px)`, grid: `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`, lines: `linear-gradient(${line} 1px, transparent 1px)` }[bg.pattern],
      }}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) void addFiles([...e.dataTransfer.files]);
        else addUrl(e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain"));
      }}
    >
      <div
        ref={view}
        data-tool={space ? "hand" : tool}
        className={cn("absolute inset-0 touch-none select-none [-webkit-touch-callout:none] [&:not([data-tool=select])_[data-press]]:pointer-events-none", cursor)}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <div ref={layer} className="absolute top-0 left-0 size-0 origin-top-left">
          {items.map((i) => (
            <ItemView key={i.id} i={draft?.id === i.id ? draft : i} hidden={edit === i.id} />
          ))}
          {draft?.id === "draft" && <ItemView i={draft} />}
          <svg className="pointer-events-none absolute size-px overflow-visible">
            <path ref={livePath} fill="none" stroke={tool === "hl" ? marker : ink} strokeWidth={tool === "hl" ? width * 5 : width} strokeLinecap="round" strokeLinejoin="round" opacity={tool === "hl" ? 0.42 : 1} />
          </svg>
          <div ref={marquee} className="pointer-events-none absolute hidden rounded-sm bg-[#2f7bf6]/12" style={{ outline: "calc(1.5px / var(--k)) solid #2f7bf6" }} />
          {box && !edit && (
            <div
              ref={selBox}
              className="pointer-events-none absolute rounded-[3px]"
              style={{
                transform: `translate(${draft?.id === first?.id ? draft!.x : box.x}px, ${draft?.id === first?.id ? draft!.y : box.y}px)`,
                width: draft && draft.id === first?.id ? draft.w : box.w,
                height: draft && draft.id === first?.id ? draft.h : box.h,
                outline: "calc(2px / var(--k)) solid #2f7bf6",
                outlineOffset: "calc(4px / var(--k))",
              }}
            >
              {chosen.length === 1 && (
                <span
                  data-corner
                  className="pointer-events-auto absolute grid cursor-nwse-resize place-items-center"
                  style={{ width: "calc(44px / var(--k))", height: "calc(44px / var(--k))", right: "calc(-26px / var(--k))", bottom: "calc(-26px / var(--k))" }}
                >
                  <span className="rounded-full bg-white shadow" style={{ width: "calc(16px / var(--k))", height: "calc(16px / var(--k))", border: "calc(3px / var(--k)) solid #2f7bf6" }} />
                </span>
              )}
            </div>
          )}
          {isWritten(editing) && <Writer key={editing.id} item={editing} area={area} mirror={mirror} onDone={finishEdit} />}
        </div>
      </div>

      {!items.length && !draft && (
        <p className={cn("pointer-events-none absolute inset-x-8 top-1/2 -translate-y-1/2 text-center text-sm", dark ? "text-white/60" : "text-slate-500")}>Elige una herramienta abajo, o pega una imagen, un enlace o un texto.</p>
      )}

      {/* top bar */}
      <div data-ui className="pointer-events-none absolute inset-x-3 top-[max(0.75rem,var(--safe-top))] flex items-start justify-between gap-2">
        <div className="glass glass-strong pointer-events-auto flex h-12 min-w-0 items-center gap-1 !rounded-2xl px-1.5">
          <Link href={back} aria-label="Volver" onClick={() => edit && finishEdit()} className="grid size-9 shrink-0 place-items-center rounded-xl text-muted hover:bg-white/5 hover:text-fg">
            <ArrowLeft className="size-[18px]" />
          </Link>
          <Title key={board.title} title={board.title} onSave={(title) => update("stationBoards", id, { title })} />
        </div>
        <div className="glass glass-strong pointer-events-auto flex h-12 shrink-0 items-center !rounded-2xl px-1.5">
          <Tip label="Deshacer" disabled={!steps.undo} onClick={() => step(undo, redo)}>
            <Undo2 />
          </Tip>
          <Tip label="Rehacer" disabled={!steps.redo} onClick={() => step(redo, undo)}>
            <Redo2 />
          </Tip>
          <span className="hidden items-center sm:flex">
            <Tip label="Alejar" onClick={() => zoomBy(1 / 1.25)}>
              <Minus />
            </Tip>
            <button type="button" onClick={() => zoomBy(1 / getCam().k)} aria-label="Tamaño real" className="w-11 text-center font-mono text-[11px] text-muted tabular-nums hover:text-fg">
              {zoom}%
            </button>
            <Tip label="Acercar" onClick={() => zoomBy(1.25)}>
              <Plus />
            </Tip>
          </span>
          <Tip label="Ver todo" onClick={() => fit(boundsOf(live.current), PAD, 1.2)}>
            <Scan />
          </Tip>
          <Tip label="Fondo de la pizarra" on={panel === "bg"} onClick={() => setPanel(panel === "bg" ? null : "bg")}>
            <PaintBucket />
          </Tip>
        </div>
      </div>
      {panel === "bg" && (
        <div data-ui className="glass glass-strong absolute top-[calc(max(0.75rem,var(--safe-top))+3.5rem)] right-3 w-64 space-y-3 !rounded-2xl p-3.5">
          <Dots label="Color del fondo" colors={BOARD_COLORS} value={bg.color} onPick={(color) => update("stationBoards", id, { background: { ...bg, color } })} custom />
          <div className="grid grid-cols-2 gap-1.5">
            {PATTERNS.map((p) => (
              <button key={p.id} type="button" aria-pressed={bg.pattern === p.id} onClick={() => update("stationBoards", id, { background: { ...bg, pattern: p.id } })} className={cn("h-9 rounded-xl border text-xs font-medium", bg.pattern === p.id ? "border-accent/50 bg-accent/15 text-accent" : "border-white/10 text-muted hover:text-fg")}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* bottom bars */}
      <div data-ui className="pointer-events-none absolute inset-x-2 bottom-[max(0.6rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-2">
        {panel === "link" && (
          <LinkForm
            onAdd={(v) => {
              if (!addUrl(v)) return toast.error("Eso no parece un enlace");
              setPanel(null);
            }}
          />
        )}
        {panel === "shape" && (
          <Row label="Formas">
            {SHAPES.map((s) => (
              <Tip key={s.id} label={s.label} on={shape === s.id} onClick={() => setShape(s.id)}>
                {s.icon}
              </Tip>
            ))}
          </Row>
        )}
        {panel === "mark" && (
          <Row label="Marcadores">
            {MARKS.map((m) => {
              const Icon = MARK_ICON[m.id];
              return (
                <Tip key={m.id} label={m.label} on={mark === m.id} onClick={() => setMark(m.id)}>
                  <Icon style={{ color: m.color }} />
                </Tip>
              );
            })}
          </Row>
        )}
        {panel === "color" && inked.length > 0 && (
          <Row label="Color">
            <Dots label="Color" colors={INKS} value={(inked[0] as { color: string }).color} onPick={(color) => patch({ color })} custom />
          </Row>
        )}
        {panel === "paper" && first?.t === "note" && (
          <Row label="Papel">
            <Dots
              label="Papel"
              colors={PAPERS}
              value={first.paper}
              onPick={(c) => {
                setPaper(c);
                commit(live.current.map((i) => (sel.includes(i.id) && i.t === "note" ? { ...i, paper: c } : i)));
              }}
              custom
            />
          </Row>
        )}
        {panel === "font" && allWritten && (
          <Row label="Tipografía">
            {FONTS.map((f) => (
              <button key={f.id} type="button" aria-pressed={written[0].font === f.id} onClick={() => patch({ font: f.id })} style={{ fontFamily: fontCss(f.id) }} className={cn("h-9 shrink-0 rounded-xl px-3 text-[15px]", written[0].font === f.id ? "bg-accent/20 text-accent" : "text-fg/85 hover:bg-white/5")}>
                {f.label}
              </button>
            ))}
          </Row>
        )}

        {chosen.length > 0 && (
          <Row label="Selección" testId="selection-bar" wrap>
            {first.t === "note" && allWritten && (
              <Swatch label="Papel" color={first.paper} on={panel === "paper"} onClick={() => setPanel(panel === "paper" ? null : "paper")} square />
            )}
            {inked.length > 0 && <Swatch label="Color" color={(inked[0] as { color: string }).color} on={panel === "color"} onClick={() => setPanel(panel === "color" ? null : "color")} />}
            {allWritten && (
              <>
                <button type="button" aria-label="Tipografía" aria-pressed={panel === "font"} onClick={() => setPanel(panel === "font" ? null : "font")} style={{ fontFamily: fontCss(written[0].font) }} className={cn("h-9 shrink-0 rounded-xl px-2.5 text-[15px]", panel === "font" ? "bg-accent/20 text-accent" : "hover:bg-white/5")}>
                  Aa
                </button>
                <Tip label="Texto más pequeño" onClick={() => patch({ size: Math.max(12, Math.round(written[0].size / 1.18)) })}>
                  <Minus />
                </Tip>
                <span className="w-6 shrink-0 text-center font-mono text-[11px] text-muted">{written[0].size}</span>
                <Tip label="Texto más grande" onClick={() => patch({ size: Math.min(160, Math.round(written[0].size * 1.18)) })}>
                  <Plus />
                </Tip>
                <Tip label="Negrita" on={!!written[0].bold} onClick={() => patch({ bold: !written[0].bold })}>
                  <Bold />
                </Tip>
                <Tip label="Cursiva" on={!!written[0].italic} onClick={() => patch({ italic: !written[0].italic })}>
                  <Italic />
                </Tip>
                <Tip label="Alineación" onClick={() => patch({ align: written[0].align === "center" ? "right" : written[0].align === "right" ? "left" : "center" })}>
                  {written[0].align === "center" ? <AlignCenter /> : written[0].align === "right" ? <AlignRight /> : <AlignLeft />}
                </Tip>
                {written.length === 1 && !edit && (
                  <Tip label="Editar texto" onClick={() => startEdit(written[0].id)}>
                    <Pencil />
                  </Tip>
                )}
              </>
            )}
            {drawn.length === chosen.length && (
              <>
                <Tip label="Más fino" onClick={() => patch({ width: Math.max(1, Math.round(drawn[0].width * 0.7)) })}>
                  <Minus />
                </Tip>
                <Tip label="Más grueso" onClick={() => patch({ width: Math.min(80, Math.round(drawn[0].width * 1.4) + 1) })}>
                  <Plus />
                </Tip>
              </>
            )}
            {chosen.length === 1 && first.t === "shape" && first.shape !== "line" && first.shape !== "arrow" && (
              <Tip label="Relleno" on={!!first.fill} onClick={() => patch({ fill: !first.fill })}>
                <PaintBucket />
              </Tip>
            )}
            {!edit && (
              <>
                <Tip label="Traer al frente" onClick={() => order(true)}>
                  <BringToFront />
                </Tip>
                <Tip label="Enviar atrás" onClick={() => order(false)}>
                  <SendToBack />
                </Tip>
                <Tip label="Duplicar" onClick={() => copyOf(chosen, 24, 24)}>
                  <Copy />
                </Tip>
                <Tip label="Eliminar" onClick={() => drop(sel)} danger>
                  <Trash2 />
                </Tip>
              </>
            )}
          </Row>
        )}
        {!chosen.length && drawing && (
          <Row label="Trazo">
            <Dots label="Color del trazo" colors={INKS} value={tool === "hl" ? marker : ink} onPick={tool === "hl" ? setMarker : setInk} custom />
            <span className="mx-1 h-6 w-px shrink-0 bg-white/10" />
            {WIDTHS.map((w) => (
              <Tip key={w} label={`Grosor ${w}`} on={width === w} onClick={() => setWidth(w)}>
                <span className="rounded-full bg-current" style={{ width: w + 3, height: w + 3 }} />
              </Tip>
            ))}
          </Row>
        )}

        <Row label="Herramientas" testId="board-tools">
          <Tip label="Seleccionar" on={tool === "select"} onClick={() => pick("select")}>
            <MousePointer2 />
          </Tip>
          {/* with a finger the board already moves on its own */}
          <span className="hidden items-center sm:flex">
            <Tip label="Mover la pizarra" on={tool === "hand"} onClick={() => pick("hand")}>
              <Hand />
            </Tip>
            <span className="mx-1 h-6 w-px shrink-0 bg-white/10" />
          </span>
          <Tip label="Nota" on={tool === "note"} onClick={() => pick("note")}>
            <StickyNote />
          </Tip>
          <Tip label="Texto" on={tool === "text"} onClick={() => pick("text")}>
            <Type />
          </Tip>
          <Tip label="Lápiz" on={tool === "pen"} onClick={() => pick("pen")}>
            <Pencil />
          </Tip>
          <Tip label="Resaltador" on={tool === "hl"} onClick={() => pick("hl")}>
            <Highlighter />
          </Tip>
          <Tip label="Borrar trazos" on={tool === "erase"} onClick={() => pick("erase")}>
            <Eraser />
          </Tip>
          <Tip label="Formas" on={tool === "shape"} onClick={() => pick("shape", "shape")}>
            <Shapes />
          </Tip>
          <Tip label="Marcadores" on={tool === "mark"} onClick={() => pick("mark", "mark")}>
            <Stamp />
          </Tip>
          <Tip
            label="Imagen"
            onClick={() => {
              pick("select");
              file.current?.click();
            }}
          >
            <ImagePlus />
          </Tip>
          <Tip label="Enlace o vídeo" on={panel === "link"} onClick={() => pick("select", "link")}>
            <Link2 />
          </Tip>
        </Row>
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="board-file"
        onChange={(e) => {
          void addFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      <span className="sr-only" aria-live="polite">
        {items.length} elementos en la pizarra
      </span>
    </div>
  );
}

const decodeURIComponentSafe = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** The text box, on top of the note being written. The hidden copy of the text gives it its height. */
function Writer({ item, area, mirror, onDone }: { item: Written; area: React.RefObject<HTMLTextAreaElement | null>; mirror: React.RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const [text, setText] = useState(item.text);
  const pad = item.t === "note" ? NOTE_PAD : 4;
  const css: React.CSSProperties = { ...textCss(item), padding: pad, gridArea: "1 / 1" };
  return (
    <div
      data-ui
      className={cn("absolute top-0 left-0 grid", item.t === "note" && "rounded-[4px_4px_18px_4px] shadow-[0_10px_22px_-10px_rgb(0_0_0/0.45)]")}
      style={{ transform: `translate(${item.x}px, ${item.y}px)`, width: item.w, background: item.t === "note" ? item.paper : undefined, outline: "calc(2px / var(--k)) solid #2f7bf6", outlineOffset: "calc(4px / var(--k))" }}
    >
      <div ref={mirror} aria-hidden className="invisible break-words whitespace-pre-wrap" style={{ ...css, minHeight: item.t === "note" ? item.h : undefined }}>
        {`${text}\u200b`}
      </div>
      <textarea
        ref={area}
        aria-label={item.t === "note" ? "Texto de la nota" : "Texto"}
        value={text}
        maxLength={8000}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onDone();
        }}
        placeholder={item.t === "note" ? "Escribe aquí" : "Texto"}
        className="size-full resize-none overflow-hidden bg-transparent break-words outline-none select-text placeholder:text-current placeholder:opacity-40"
        style={css}
      />
    </div>
  );
}

function Title({ title, onSave }: { title: string; onSave: (t: string) => void }) {
  const [v, setV] = useState(title);
  return (
    <input
      value={v}
      maxLength={80}
      aria-label="Nombre de la pizarra"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const t = v.trim() || title;
        setV(t);
        if (t !== title) onSave(t);
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="h-9 w-32 min-w-0 rounded-lg bg-transparent px-1.5 font-display text-base font-semibold outline-none focus:bg-white/5 sm:w-56 sm:text-sm"
    />
  );
}

function LinkForm({ onAdd }: { onAdd: (v: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="glass glass-strong pointer-events-auto flex w-full max-w-md items-center gap-2 !rounded-2xl p-2"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(v);
      }}
    >
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" placeholder="Pega un enlace o un vídeo de YouTube" aria-label="Enlace" className="h-10 min-w-0 flex-1 rounded-xl bg-white/5 px-3 text-base outline-none sm:text-sm" />
      <Button type="submit" variant="primary" disabled={!v.trim()}>
        Añadir
      </Button>
    </form>
  );
}

function Row({ label, testId, wrap, children }: { label: string; testId?: string; /** two rows on a phone, so everything is in sight */ wrap?: boolean; children: React.ReactNode }) {
  return (
    <div role="toolbar" aria-label={label} data-testid={testId} className="glass glass-strong pointer-events-auto max-w-full shrink-0 !rounded-2xl">
      <div className={cn("scrollbar-none flex items-center p-1.5 sm:gap-0.5", wrap ? "flex-wrap justify-center sm:flex-nowrap" : "overflow-x-auto")}>{children}</div>
    </div>
  );
}

function Tip({ label, on, danger, disabled, onClick, children }: { label: string; on?: boolean; danger?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      // the text box keeps the keyboard while its style changes
      onPointerDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition disabled:opacity-35 [&_svg]:size-[18px]", on ? "bg-accent text-black" : danger ? "text-danger hover:bg-danger/10" : "text-fg/80 hover:bg-white/8 hover:text-fg")}
    >
      {children}
    </button>
  );
}

function Swatch({ label, color, on, square, onClick }: { label: string; color: string; on: boolean; square?: boolean; onClick: () => void }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={on} onPointerDown={(e) => e.preventDefault()} onClick={onClick} className={cn("grid size-9 shrink-0 place-items-center rounded-xl", on ? "bg-white/12" : "hover:bg-white/8")}>
      <span className={cn("size-5 border border-white/40 shadow-sm", square ? "rounded-md" : "rounded-full")} style={{ background: color }} />
    </button>
  );
}

function Dots({ label, colors, value, onPick, custom }: { label: string; colors: string[]; value: string; onPick: (c: string) => void; custom?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 flex-wrap items-center gap-1.5 px-1">
      {colors.map((c) => (
        <button key={c} type="button" aria-label={`${label} ${c}`} aria-pressed={value === c} onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(c)} className={cn("size-7 rounded-full border border-white/25", value === c && "ring-2 ring-accent ring-offset-2 ring-offset-bg-2")} style={{ background: c }} />
      ))}
      {custom && (
        <label className="relative grid size-7 cursor-pointer place-items-center rounded-full border border-white/25 bg-[conic-gradient(#e5484d,#e5b800,#2fa66a,#2f7bf6,#8b5cf6,#e5484d)]" title="Otro color">
          <input type="color" aria-label={`${label}: otro`} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#2f7bf6"} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
      )}
    </div>
  );
}
