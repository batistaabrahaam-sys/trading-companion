"use client";

import { MoreHorizontal } from "lucide-react";
import type { StationBoard } from "@/types/domain";
import { useAppStore } from "@/lib/store";
import { KIND_META } from "@/lib/station/model";
import { dayKey, formatDayKey } from "@/lib/time";
import { BoardThumb } from "./board-thumb";

export function BoardCard({ board, folder, onOpen, onEdit }: { board: StationBoard; folder?: string; onOpen: () => void; onEdit: () => void }) {
  const tz = useAppStore((s) => s.settings.timezone);
  return (
    <li className="glass group relative overflow-hidden !rounded-2xl">
      <button type="button" onClick={onOpen} className="block w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60" data-testid="board-card">
        <BoardThumb board={board} className="aspect-[4/3] w-full" />
        <span className="block px-3 pt-2.5 pb-3">
          <span className="flex items-center gap-2 pr-8">
            <span className="size-2 shrink-0 rounded-full" style={{ background: KIND_META[board.kind].color }} title={KIND_META[board.kind].label} />
            <span className="truncate text-[13px] font-semibold">{board.title}</span>
          </span>
          <span className="mt-0.5 block truncate text-[11px] text-muted">
            {folder ? `${folder} · ` : ""}
            {formatDayKey(dayKey(new Date(board.updatedAt), tz), { day: "numeric", month: "short" })}
          </span>
        </span>
      </button>
      <button type="button" onClick={onEdit} aria-label={`Opciones de ${board.title}`} className="absolute right-1.5 bottom-3 grid size-9 place-items-center rounded-lg text-muted hover:bg-white/8 hover:text-fg">
        <MoreHorizontal className="size-4" />
      </button>
    </li>
  );
}
