"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { CURRENT_UPDATE } from "@/lib/updates";

/**
 * Signing up only asks for an email, so many accounts had no name. Asked on the home page, once per visit, after the tour
 * and "Novedades", and only when the account's own settings have already been downloaded.
 */
export function NamePrompt() {
  const hydrated = useHydrated();
  const pathname = usePathname();
  const missing = useAppStore((s) => !s.settings.displayName.trim() && s.settings.tourDone && s.settings.seenUpdate >= CURRENT_UPDATE);
  const setSettings = useAppStore((s) => s.setSettings);
  const synced = useSyncStatus((s) => s.mode === "cloud" && !!s.email && !!s.lastSyncedAt);
  const [later, setLater] = useState(false);
  const [name, setName] = useState("");
  const open = hydrated && missing && synced && !later && pathname === "/app";
  const value = name.trim();

  return (
    <Dialog open={open} onOpenChange={(o) => !o && setLater(true)}>
      {open && (
        <DialogContent title="¿Cómo te llamas?" description="Así te saludamos en el inicio." className="max-w-sm">
          <form
            className="space-y-4"
            data-testid="name-prompt"
            onSubmit={(e) => {
              e.preventDefault();
              if (!value) return;
              setSettings({ displayName: value });
              toast.success(`Hola, ${value}`);
            }}
          >
            <Field label="Tu nombre o apodo" hint="También lo ve el equipo fundador de la app. Puedes cambiarlo en Configuración.">
              <Input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} autoComplete="given-name" autoFocus placeholder="Ej.: Alex" />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setLater(true)}>
                Ahora no
              </Button>
              <Button type="submit" variant="primary" disabled={!value}>
                Guardar
              </Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}
