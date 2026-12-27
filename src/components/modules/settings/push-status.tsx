"use client";

import { useState } from "react";
import { BellRing, Share } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useSyncStatus } from "@/lib/sync/status";
import { enablePush, testPush, usePush } from "@/lib/notifications/push";
import { Button } from "@/components/ui/button";

/** Under the notifications switch: what is missing on this device, or a way to try it. */
export function PushStatusNote() {
  const status = usePush((s) => s.status);
  const on = useAppStore((s) => s.settings.notifications);
  const cloud = useSyncStatus((s) => s.mode === "cloud");
  const [busy, setBusy] = useState(false);
  if (!cloud) return null;
  if (status === "install")
    return (
      <p className="mb-3 flex gap-2.5 rounded-xl border border-orange/25 bg-orange/10 p-3 text-xs">
        <Share className="size-4 shrink-0 text-orange" />
        <span>En iPhone y iPad los avisos solo llegan a la app instalada. En Safari toca Compartir, después «Añadir a pantalla de inicio», abre la app desde ese icono y activa aquí las notificaciones.</span>
      </p>
    );
  if (status === "denied") return <p className="mb-3 rounded-xl border border-orange/25 bg-orange/10 p-3 text-xs">Las notificaciones están bloqueadas en este dispositivo. Permítelas en los ajustes del navegador o del teléfono y vuelve a abrir la app.</p>;
  if (!on) return null;
  if (status === "error")
    return (
      <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-orange/25 bg-orange/10 p-3 text-xs">
        <span className="min-w-0 flex-1">No se pudo conectar este dispositivo. Los avisos solo saldrán con la app abierta.</span>
        <Button size="sm" variant="glass" onClick={() => void enablePush()}>
          Reintentar
        </Button>
      </div>
    );
  if (status !== "on") return null;
  return (
    <div className="mb-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/8 bg-white/[0.03] p-3 text-xs">
      <BellRing className="size-4 shrink-0 text-emerald" />
      <span className="min-w-0 flex-1 basis-44 text-muted">Este dispositivo recibe avisos con la app cerrada.</span>
      <Button
        size="sm"
        variant="glass"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          testPush()
            .then(
              () => toast.success("Cierra la app ahora", { description: "La prueba te llega en menos de un minuto." }),
              () => toast.error("No se pudo enviar la prueba"),
            )
            .finally(() => setBusy(false));
        }}
      >
        Enviar prueba
      </Button>
    </div>
  );
}
