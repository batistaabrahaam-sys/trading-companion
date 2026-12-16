"use client";

import { Cloud, CloudOff, HardDrive, RefreshCw, AlertTriangle } from "lucide-react";
import { useSyncStatus } from "@/lib/sync/status";
import { cn } from "@/lib/utils";

export function SyncBadge({ compact }: { compact?: boolean }) {
  const { mode, state, email } = useSyncStatus();
  const meta =
    mode === "local"
      ? { icon: HardDrive, label: "Modo local", desc: "Datos guardados en este dispositivo", cls: "text-muted" }
      : state === "syncing"
        ? { icon: RefreshCw, label: "Sincronizando", desc: email ?? "", cls: "text-cyan" }
        : state === "error"
          ? { icon: AlertTriangle, label: "Error de sync", desc: "Se reintentará", cls: "text-orange" }
          : state === "offline"
            ? { icon: CloudOff, label: "Sin conexión", desc: "Cambios en cola", cls: "text-orange" }
            : { icon: Cloud, label: "Sincronizado", desc: email ?? "", cls: "text-emerald" };
  const Icon = meta.icon;
  return (
    <div className={cn("flex items-center gap-2.5", compact && "gap-1.5")} title={meta.desc}>
      <Icon className={cn("size-4 shrink-0", meta.cls, state === "syncing" && "animate-spin")} />
      {!compact && (
        <div className="min-w-0 leading-tight">
          <p className={cn("text-xs font-medium", meta.cls)}>{meta.label}</p>
          <p className="truncate text-[11px] text-muted/80">{meta.desc}</p>
        </div>
      )}
    </div>
  );
}
