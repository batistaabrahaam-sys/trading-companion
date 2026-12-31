"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { FolderPlus, Info, LayoutGrid, Maximize2, Minimize2, Minus, NotebookPen, Palette, Plus, Presentation, Scan, Search, TrendingDown } from "lucide-react";
import { toast } from "sonner";
import type { StationBoard, StationFolder, StationKind } from "@/types/domain";
import { allow } from "@/lib/iglu/membership";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useToday } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { addDaysKey } from "@/lib/time";
import { DESK_H, DESK_W, FOLDER_SIZE, KINDS, SHEET_SIZE, PAD_TITLE, freeSpot, newBoard, newPad, padLines, tidy } from "@/lib/station/model";
import { uploadPending } from "@/lib/station/images";
import { MAX, stationPoints, type StationPoints } from "@/lib/station/points";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState, GlassPanel, PageSkeleton } from "@/components/ui/panel";
import { ProgressRing } from "@/components/ui/progress-ring";
import { Segmented } from "@/components/ui/segmented";
import { cn } from "@/lib/utils";
import { EventCards } from "@/components/iglu/events";
import { TrialNote } from "@/components/iglu/iglu";
import { BoardCard } from "./board-card";
import { DECOR_BOXES, Desk, type DeskHandle, type DeskThing } from "./desk";
import { DeskDialog, EditDialog, FolderDialog, type Editing } from "./dialogs";

type Tab = "boards" | "studio";
const DELETED_KEEP_DAYS = 7;

export function StationView({ initialTab, initialFolder }: { initialTab: Tab; initialFolder: string | null }) {
  const hydrated = useHydrated();
  const router = useRouter();
  const boards = useCollection("stationBoards");
  const folders = useCollection("stationFolders");
  const prefs = useAppStore((s) => s.settings.station);
  const today = useToday();
  const onlyHere = useSyncStatus((s) => s.mode === "cloud" && s.missing.includes("stationBoards"));
  const { create, update } = useAppStore.getState();

  const [tab, setTab] = useState<Tab>(initialTab);
  const [kind, setKind] = useState<StationKind | "all">("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Editing>(null);
  const [openFolder, setOpenFolder] = useState<string | null>(initialFolder);
  const [styling, setStyling] = useState(false);
  const [full, setFull] = useState(false);
  const desk = useRef<DeskHandle>(null);

  const points = useMemo(() => (today ? stationPoints(boards, folders, today) : null), [boards, folders, today]);
  const tomorrow = useMemo(() => (today ? stationPoints(boards, folders, addDaysKey(today, 1)).total : 0), [boards, folders, today]);

  // pictures still not in the account, and the content of boards deleted a while ago
  useEffect(() => {
    if (!hydrated) return;
    const all = Object.values(useAppStore.getState().stationBoards);
    void uploadPending(all.filter((b) => !b.deletedAt).flatMap((b) => b.items.flatMap((i) => (i.t === "image" ? [i.img] : []))));
    const old = new Date(Date.now() - DELETED_KEEP_DAYS * 864e5).toISOString();
    for (const b of all) if (b.deletedAt && b.deletedAt < old && (b.items.length || b.pad?.text)) update("stationBoards", b.id, { items: [], pad: null });
  }, [hydrated, update]);

  const things = useMemo<DeskThing[]>(() => {
    const live = new Set(folders.map((f) => f.id));
    const count = new Map<string, number>();
    for (const b of boards) if (b.folderId) count.set(b.folderId, (count.get(b.folderId) ?? 0) + 1);
    return [
      ...folders.map((folder): DeskThing => ({ id: folder.id, type: "folder", folder, count: count.get(folder.id) ?? 0 })),
      // a board whose folder is gone lies on the desk
      ...boards.filter((b) => !b.folderId || !live.has(b.folderId)).map((board): DeskThing => ({ id: board.id, type: "board", board })),
    ];
  }, [boards, folders]);
  const dimmed = useMemo(() => new Set(kind === "all" ? [] : things.filter((t) => (t.type === "folder" ? t.folder.kind : t.board.kind) !== kind).map((t) => t.id)), [things, kind]);

  if (!hydrated || !today || !points) return <PageSkeleton />;

  const spot = (size: { w: number; h: number }) => {
    const c = desk.current?.center() ?? { x: DESK_W / 2, y: DESK_H / 2 };
    const taken = things.map((t) => (t.type === "folder" ? { x: t.folder.x, y: t.folder.y, ...FOLDER_SIZE } : { x: t.board.x, y: t.board.y, ...SHEET_SIZE }));
    if (prefs.plant) taken.push(DECOR_BOXES.plant);
    if (prefs.coffee) taken.push(DECOR_BOXES.coffee);
    return freeSpot(c.x, c.y, size, taken);
  };
  const open = (b: StationBoard) => {
    const from = tab === "studio" ? (openFolder ? `folder:${openFolder}` : "studio") : "boards";
    router.push(`/app/station/${b.id}?from=${from}`);
  };
  const newOne = (folder: StationFolder | null = null, pad = false) => {
    const b = create("stationBoards", newBoard({ ...(pad ? { format: "pad", pad: newPad(), title: PAD_TITLE } : {}), ...spot(SHEET_SIZE), folderId: folder?.id ?? null, kind: folder?.kind ?? (kind === "all" ? "personal" : kind) }));
    open(b);
  };
  const createFolder = (f: Pick<StationFolder, "name" | "kind" | "color">) => create("stationFolders", { ...f, ...spot(FOLDER_SIZE) });
  const starter = () => {
    if (!allow("folders", 4)) return;
    KINDS.slice(0, 4).forEach((k, n) => create("stationFolders", { name: k.label, kind: k.id, color: k.color, x: DESK_W / 2 - 254 + (n % 2) * 288, y: DESK_H / 2 - 200 + Math.floor(n / 2) * 216 }));
    setTimeout(() => desk.current?.fitAll(), 30);
    toast.success("Carpetas listas");
  };
  const arrange = () => {
    const before = things.map((t) => ({ t, x: t.type === "folder" ? t.folder.x : t.board.x, y: t.type === "folder" ? t.folder.y : t.board.y }));
    const list = [...things].sort((a, b) => {
      const ka = a.type === "folder" ? a.folder : a.board;
      const kb = b.type === "folder" ? b.folder : b.board;
      const order = (k: StationKind) => KINDS.findIndex((x) => x.id === k);
      return Number(a.type === "board") - Number(b.type === "board") || order(ka.kind) - order(kb.kind) || ka.createdAt.localeCompare(kb.createdAt);
    });
    // rows as wide as the screen allows, below the plant
    const wide = Math.max(560, Math.min(DESK_W - 420, desk.current?.area().w ?? 1200) - 60);
    const spots = tidy(list.map((t) => ({ id: t.id, ...(t.type === "folder" ? FOLDER_SIZE : SHEET_SIZE) })), { x: 330, y: 90, w: wide, h: DESK_H });
    const put = (rows: { t: DeskThing; x: number; y: number }[]) => rows.forEach(({ t, x, y }) => update(t.type === "folder" ? "stationFolders" : "stationBoards", t.id, { x, y }));
    put(list.map((t) => ({ t, ...spots.get(t.id)! })));
    setTimeout(() => desk.current?.fitAll(), 30);
    toast.success("Escritorio ordenado", { action: { label: "Deshacer", onClick: () => put(before) } });
  };
  const changeTab = (t: Tab) => {
    setTab(t);
    window.history.replaceState(null, "", t === "studio" ? "/app/station?tab=studio" : "/app/station");
  };

  const names = new Map(folders.map((f) => [f.id, f.name]));
  const needle = q.trim().toLowerCase();
  const shown = boards
    .filter((b) => (kind === "all" || b.kind === kind) && (!needle || b.title.toLowerCase().includes(needle) || b.items.some((i) => (i.t === "note" || i.t === "text") && i.text.toLowerCase().includes(needle)) || padLines(b.pad?.text).some((l) => l.text.toLowerCase().includes(needle))))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const folder = folders.find((f) => f.id === openFolder) ?? null;

  const filters = (
    <div className="scrollbar-none -mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1">
      {[{ id: "all" as const, label: "Todo", color: "" }, ...KINDS].map((k) => (
        <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)} className={cn("glass flex h-8 shrink-0 items-center gap-2 !rounded-full px-3 text-xs font-medium", kind === k.id ? "!border-accent/50 text-fg" : "text-muted")}>
          {k.color && <span className="size-2 rounded-full" style={{ background: k.color }} />}
          {k.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Station"
        title="Tus ideas, a la vista"
        description="Pizarras para dibujar y juntar ideas, blocs para escribir, y un escritorio para tenerlo todo en orden."
        actions={
          <>
            <Button variant="primary" onClick={() => newOne()}>
              <Plus /> Nueva pizarra
            </Button>
            <Button onClick={() => newOne(null, true)}>
              <NotebookPen /> Nuevo bloc
            </Button>
          </>
        }
      />
      <TrialNote />
      <EventCards area="station" />
      <PointsCard p={points} tomorrow={tomorrow} />
      {onlyHere && (
        <p className="flex items-start gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-xs text-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-accent" /> Por ahora Station se guarda solo en este dispositivo. Pronto se sincronizará con tu cuenta, sin que tengas que hacer nada.
        </p>
      )}
      <Segmented<Tab>
        className="[&_span]:whitespace-nowrap"
        value={tab}
        onChange={changeTab}
        options={[
          { value: "boards", label: "Pizarras y blocs" },
          { value: "studio", label: "Studio" },
        ]}
      />

      {tab === "boards" ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {filters}
            {boards.length > 3 && (
              <label className="relative block sm:w-60">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o texto" aria-label="Buscar en Station" className="pl-9" />
              </label>
            )}
          </div>
          {shown.length ? (
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
              {shown.map((b) => (
                <BoardCard key={b.id} board={b} folder={b.folderId ? names.get(b.folderId) : undefined} onOpen={() => open(b)} onEdit={() => setEditing({ what: "board", board: b })} />
              ))}
            </ul>
          ) : (
            <GlassPanel>
              <EmptyState
                icon={<Presentation />}
                title={boards.length ? "Nada por aquí" : "Tu primera pizarra"}
                description={boards.length ? "Prueba con otro tipo o con otra búsqueda." : "Notas, dibujos, imágenes, enlaces y vídeos en un mismo lugar. Si solo quieres escribir, crea un bloc."}
                action={
                  boards.length ? undefined : (
                    <Button variant="primary" size="sm" onClick={() => newOne()}>
                      <Plus /> Crear pizarra
                    </Button>
                  )
                }
              />
            </GlassPanel>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {filters}
            <div className="scrollbar-none -mx-1 flex shrink-0 gap-2 overflow-x-auto px-1 *:shrink-0">
              {!folders.length && things.length > 0 && (
                <Button size="sm" onClick={starter}>
                  <FolderPlus /> Crear carpetas
                </Button>
              )}
              <Button size="sm" onClick={() => allow("folders") && setEditing({ what: "folder", folder: null })}>
                <FolderPlus /> Nueva carpeta
              </Button>
              <Button size="sm" onClick={arrange} disabled={things.length < 2}>
                <LayoutGrid /> Ordenar
              </Button>
              <Button size="sm" onClick={() => setStyling(true)}>
                <Palette /> Personalizar
              </Button>
            </div>
          </div>
          {/* below the dialogs, above the menu */}
          <div className={cn(full ? "fixed inset-0 z-[55] !m-0 bg-bg" : "relative h-[calc(100dvh-17rem)] min-h-[26rem] overflow-hidden rounded-3xl border border-white/10 shadow-[0_24px_60px_-24px_rgb(0_0_0/0.7)]")}>
            <Desk
              ref={desk}
              things={things}
              prefs={prefs}
              dimmed={dimmed}
              className="size-full"
              onOpen={(t) => (t.type === "folder" ? setOpenFolder(t.id) : open(t.board))}
              onMenu={(t) => setEditing(t.type === "folder" ? { what: "folder", folder: t.folder } : { what: "board", board: t.board })}
              onPlace={(t, x, y) => update(t.type === "folder" ? "stationFolders" : "stationBoards", t.id, t.type === "board" ? { x, y, folderId: null } : { x, y })}
              onDrop={(boardId, folderId) => {
                const b = boards.find((x) => x.id === boardId);
                const f = folders.find((x) => x.id === folderId);
                if (!b || !f) return;
                update("stationBoards", boardId, { folderId, kind: f.kind });
                toast.success(`Guardado en ${names.get(folderId)}`, { action: { label: "Deshacer", onClick: () => update("stationBoards", boardId, { folderId: null, kind: b.kind, x: b.x, y: b.y }) } });
              }}
            />
            <div className={cn("glass glass-strong absolute right-3 flex !rounded-2xl p-1", full ? "bottom-[max(0.75rem,env(safe-area-inset-bottom))]" : "bottom-3")}>
              <Button size="icon" variant="ghost" aria-label="Alejar" title="Alejar" onClick={() => desk.current?.zoom(1 / 1.3)}>
                <Minus />
              </Button>
              <Button size="icon" variant="ghost" aria-label="Acercar" title="Acercar" onClick={() => desk.current?.zoom(1.3)}>
                <Plus />
              </Button>
              <Button size="icon" variant="ghost" aria-label="Ver todo" title="Ver todo" onClick={() => desk.current?.fitAll()}>
                <Scan />
              </Button>
              <Button size="icon" variant="ghost" aria-label={full ? "Salir de pantalla completa" : "Pantalla completa"} title={full ? "Salir de pantalla completa" : "Pantalla completa"} onClick={() => setFull((v) => !v)}>
                {full ? <Minimize2 /> : <Maximize2 />}
              </Button>
            </div>
            {!things.length && (
              <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
                <div className="glass glass-strong pointer-events-auto max-w-xs p-5 text-center">
                  <p className="font-display text-base font-semibold">Tu escritorio está libre</p>
                  <p className="mt-1 text-xs text-muted">Empieza con cuatro carpetas: Personal, Trading, Gimnasio y Estudio. Luego puedes cambiarlas.</p>
                  <Button variant="primary" size="sm" className="mt-3" onClick={starter}>
                    <FolderPlus /> Crear carpetas
                  </Button>
                </div>
              </div>
            )}
          </div>
          <p className="text-xs text-muted">Arrastra para mover. Suelta una pizarra o un bloc sobre una carpeta para guardarlo dentro. Usa dos dedos para acercar.</p>
        </div>
      )}

      <FolderDialog folder={editing ? null : folder} boards={folder ? boards.filter((b) => b.folderId === folder.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) : []} onClose={() => setOpenFolder(null)} onOpen={open} onNew={newOne} onEdit={setEditing} />
      <EditDialog editing={editing} folders={folders} boards={boards} onClose={() => setEditing(null)} onCreateFolder={createFolder} />
      <DeskDialog open={styling} onClose={() => setStyling(false)} />
    </div>
  );
}

function PointsCard({ p, tomorrow }: { p: StationPoints; tomorrow: number }) {
  const [help, setHelp] = useState(false);
  const rows = [
    { label: "Contenido", value: p.content, max: MAX.content, hint: "Cuánto hay escrito, dibujado y guardado." },
    { label: "Orden", value: p.order, max: MAX.order, hint: "Pizarras, blocs y carpetas con contenido de verdad dentro." },
    { label: "Constancia", value: p.habit, max: MAX.habit, hint: "Días con algo nuevo en las últimas dos semanas." },
  ];
  return (
    <GlassPanel data-testid="station-points" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex items-center gap-4">
        <ProgressRing value={p.total / 100} size={84} stroke={7}>
          <span className="font-display text-2xl font-semibold tabular-nums">{p.total}</span>
        </ProgressRing>
        <div>
          <p className="font-display text-[15px] font-semibold">Puntos de Station</p>
          <p className="text-xs text-muted">{p.total >= 100 ? "Al máximo" : "de 100"}</p>
          <button type="button" onClick={() => setHelp((v) => !v)} aria-expanded={help} className="mt-1 text-xs font-medium text-accent hover:underline">
            {help ? "Ocultar" : "Ver cómo se calculan"}
          </button>
        </div>
      </div>
      <div className={cn("min-w-0 flex-1 space-y-2.5", !help && "hidden sm:block")}>
        {rows.map((r) => (
          <div key={r.label}>
            <div className="mb-1 flex justify-between text-xs">
              <span className="font-medium">{r.label}</span>
              <span className="text-muted tabular-nums">
                {r.value} / {r.max}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
              <div className="h-full rounded-full bg-accent transition-[width] duration-700" style={{ width: `${(r.value / r.max) * 100}%` }} />
            </div>
            {help && <p className="mt-1 text-[11px] text-muted">{r.hint}</p>}
          </div>
        ))}
        {help && <p className="text-[11px] text-muted">Las notas vacías, los textos repetidos y las carpetas sin nada dentro no suman. Si borras contenido o pasan los días sin actividad, los puntos bajan.</p>}
        {tomorrow < p.total && (
          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <TrendingDown className="size-3.5" /> Si no añades nada nuevo, mañana bajarás a {tomorrow}.
          </p>
        )}
      </div>
    </GlassPanel>
  );
}
