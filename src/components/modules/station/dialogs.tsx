"use client";

import { useState } from "react";
import { FolderOpen, NotebookPen, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { StationBoard, StationFolder, StationKind, StationPrefs } from "@/types/domain";
import { useAppStore } from "@/lib/store";
import { DEFAULT_STATION, DESK_COLORS, FOLDER_COLORS, KINDS, KIND_META, MATERIALS, deskSurface, isPad } from "@/lib/station/model";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/panel";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { BoardCard } from "./board-card";

/** Above the full-screen desk. */
const TOP = "z-[70]";

export type Editing = { what: "folder"; folder: StationFolder | null } | { what: "board"; board: StationBoard } | null;

/** Deletes with the option to undo. A folder leaves its boards on the desk. */
export function removeThing(e: { folder: StationFolder; inside: StationBoard[] } | { board: StationBoard }) {
  const { remove, restore, update } = useAppStore.getState();
  if ("board" in e) {
    remove("stationBoards", e.board.id);
    toast(isPad(e.board) ? "Bloc eliminado" : "Pizarra eliminada", { action: { label: "Deshacer", onClick: () => restore("stationBoards", e.board.id) } });
    return;
  }
  const { folder, inside } = e;
  inside.forEach((b, n) => update("stationBoards", b.id, { folderId: null, x: folder.x + n * 26, y: folder.y + n * 26 }));
  remove("stationFolders", folder.id);
  toast("Carpeta eliminada", {
    description: inside.length ? "Lo que tenía dentro queda en el escritorio." : undefined,
    action: {
      label: "Deshacer",
      onClick: () => {
        restore("stationFolders", folder.id);
        inside.forEach((b) => update("stationBoards", b.id, { folderId: folder.id, x: b.x, y: b.y }));
      },
    },
  });
}

export function EditDialog({ editing, folders, boards, onClose, onCreateFolder }: { editing: Editing; folders: StationFolder[]; boards: StationBoard[]; onClose: () => void; onCreateFolder: (f: Pick<StationFolder, "name" | "kind" | "color">) => void }) {
  return (
    <Dialog open={!!editing} onOpenChange={(o) => !o && onClose()}>
      {editing && (
        <DialogContent className={TOP} title={editing.what === "board" ? (isPad(editing.board) ? "Editar bloc" : "Editar pizarra") : editing.folder ? "Editar carpeta" : "Nueva carpeta"} description={editing.what === "board" ? "Nombre, tipo y lugar." : "Elige un tipo y un color para reconocerla."}>
          <EditForm key={editing.what === "board" ? editing.board.id : (editing.folder?.id ?? "new")} editing={editing} folders={folders} boards={boards} onClose={onClose} onCreateFolder={onCreateFolder} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function EditForm({ editing, folders, boards, onClose, onCreateFolder }: { editing: NonNullable<Editing>; folders: StationFolder[]; boards: StationBoard[]; onClose: () => void; onCreateFolder: (f: Pick<StationFolder, "name" | "kind" | "color">) => void }) {
  const thing = editing.what === "board" ? editing.board : editing.folder;
  const [name, setName] = useState(editing.what === "board" ? editing.board.title : (editing.folder?.name ?? ""));
  const [kind, setKind] = useState<StationKind>(thing?.kind ?? "personal");
  const [color, setColor] = useState(editing.what === "folder" ? (editing.folder?.color ?? KIND_META.personal.color) : "");
  const [folderId, setFolderId] = useState(editing.what === "board" ? (editing.board.folderId ?? "") : "");
  const { update } = useAppStore.getState();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const label = name.trim();
        if (!label) return;
        if (editing.what === "board") update("stationBoards", editing.board.id, { title: label, kind, folderId: folderId || null });
        else if (editing.folder) update("stationFolders", editing.folder.id, { name: label, kind, color });
        else onCreateFolder({ name: label, kind, color });
        onClose();
      }}
    >
      <Field label="Nombre">
        <Input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={editing.what === "board" ? "Mis ideas" : "Mis apuntes"} required autoFocus={!thing} />
      </Field>
      <Field group label="Tipo">
        <div className="flex flex-wrap gap-1.5">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => {
                // the colour follows the kind until another one is chosen
                if (color === KIND_META[kind].color) setColor(k.color);
                setKind(k.id);
              }}
              className={cn("flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium", kind === k.id ? "border-accent/50 bg-accent/15 text-fg" : "border-white/10 text-muted hover:text-fg")}
            >
              <span className="size-2 rounded-full" style={{ background: k.color }} /> {k.label}
            </button>
          ))}
        </div>
      </Field>
      {editing.what === "folder" ? (
        <Field group label="Color">
          <Swatches colors={FOLDER_COLORS.map((hex) => ({ hex, label: hex }))} value={color} onPick={setColor} />
        </Field>
      ) : (
        <Field label="Lugar">
          <Select value={folderId} onChange={(e) => setFolderId(e.target.value)}>
            <option value="">Sobre el escritorio</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="flex items-center justify-between gap-2 pt-1">
        {thing ? (
          <Button
            variant="danger"
            onClick={() => {
              removeThing(editing.what === "board" ? { board: editing.board } : { folder: editing.folder!, inside: boards.filter((b) => b.folderId === editing.folder!.id) });
              onClose();
            }}
          >
            <Trash2 /> Eliminar
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          {thing ? "Guardar" : "Crear carpeta"}
        </Button>
      </div>
    </form>
  );
}

function Swatches({ colors, value, onPick }: { colors: { hex: string; label: string }[]; value: string; onPick: (c: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {colors.map((c) => (
        <button key={c.hex} type="button" title={c.label} aria-label={c.label} aria-pressed={value === c.hex} onClick={() => onPick(c.hex)} className={cn("size-8 rounded-full border border-white/20", value === c.hex && "ring-2 ring-accent ring-offset-2 ring-offset-bg-2")} style={{ background: c.hex }} />
      ))}
      <label className={cn("relative size-8 cursor-pointer rounded-full border border-white/20 bg-[conic-gradient(#e5484d,#e5b800,#2fa66a,#2f7bf6,#8b5cf6,#e5484d)]", !colors.some((c) => c.hex === value) && "ring-2 ring-accent ring-offset-2 ring-offset-bg-2")} title="Otro color">
        <input type="color" aria-label="Otro color" value={value} onChange={(e) => onPick(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
      </label>
    </div>
  );
}

/** What a folder has inside. */
export function FolderDialog({ folder, boards, onClose, onOpen, onNew, onEdit }: { folder: StationFolder | null; boards: StationBoard[]; onClose: () => void; onOpen: (b: StationBoard) => void; onNew: (f: StationFolder, pad: boolean) => void; onEdit: (e: Editing) => void }) {
  return (
    <Dialog open={!!folder} onOpenChange={(o) => !o && onClose()}>
      {folder && (
        <DialogContent className={cn(TOP, "sm:max-w-3xl")} title={folder.name} description={`${KIND_META[folder.kind].label} · ${boards.length} ${boards.length === 1 ? "elemento" : "elementos"}`}>
          <div className="mb-4 flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => onNew(folder, false)}>
              <Plus /> Nueva pizarra
            </Button>
            <Button size="sm" onClick={() => onNew(folder, true)}>
              <NotebookPen /> Nuevo bloc
            </Button>
            <Button size="sm" onClick={() => onEdit({ what: "folder", folder })}>
              <Pencil /> Editar carpeta
            </Button>
          </div>
          {boards.length ? (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {boards.map((b) => (
                <BoardCard key={b.id} board={b} onOpen={() => onOpen(b)} onEdit={() => onEdit({ what: "board", board: b })} />
              ))}
            </ul>
          ) : (
            <EmptyState compact icon={<FolderOpen />} title="Carpeta vacía" description="Crea una pizarra o un bloc aquí, o arrástralos desde el escritorio." />
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

/** Material, colour and objects of the desk. Everything is applied at once. */
export function DeskDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const p = useAppStore((s) => s.settings.station);
  const set = (patch: Partial<StationPrefs>) => useAppStore.getState().setSettings({ station: { ...p, ...patch } });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {open && (
        <DialogContent className={TOP} title="Personalizar escritorio" description="Material, color y objetos.">
          <div className="space-y-5">
            <Field group label="Material">
              <div className="grid grid-cols-4 gap-2">
                {MATERIALS.map((m) => (
                  <button key={m.id} type="button" aria-pressed={p.material === m.id} onClick={() => set({ material: m.id })} className={cn("overflow-hidden rounded-xl border text-xs font-medium", p.material === m.id ? "border-accent ring-1 ring-accent" : "border-white/10 text-muted")}>
                    <span className="block h-14" style={{ ...deskSurface({ material: m.id, color: p.color }), backgroundSize: m.id === "leather" ? "300px" : m.id === "matte" ? "256px" : "640px" }} />
                    <span className="block py-1.5">{m.label}</span>
                  </button>
                ))}
              </div>
            </Field>
            <Field group label="Color">
              <Swatches colors={DESK_COLORS} value={p.color} onPick={(color) => set({ color })} />
            </Field>
            <Field group label="Objetos">
              <div className="space-y-2">
                {(
                  [
                    ["lamp", "Luz de lámpara"],
                    ["plant", "Planta"],
                    ["coffee", "Taza de café"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="glass-inset flex h-11 items-center justify-between rounded-xl px-3 text-sm">
                    {label}
                    <Switch checked={p[key]} onCheckedChange={(v) => set({ [key]: v })} aria-label={label} />
                  </label>
                ))}
              </div>
            </Field>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => set(DEFAULT_STATION)}>
                Volver al original
              </Button>
              <Button variant="primary" onClick={onClose}>
                Listo
              </Button>
            </div>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}
