"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Download, LogOut, Upload, Trash2, User, Palette, Bell, LayoutGrid, SlidersHorizontal, Database, Cloud, AppWindow, ChevronRight, Compass } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { listTimezones, browserTimezone } from "@/lib/time";
import { requestNotificationPermission, notify } from "@/lib/notifications/engine";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Field, Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ACCENT_DOT } from "@/components/ui/badge";
import { WIDGET_META } from "@/components/dashboard/dashboard";
import { cn } from "@/lib/utils";
import { COLLECTIONS, type AccentName } from "@/types/domain";

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm">{title}</p>
        {desc && <p className="text-xs text-muted">{desc}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function SettingsView() {
  const hydrated = useHydrated();
  const router = useRouter();
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const sync = useSyncStatus();
  const zones = useMemo(() => listTimezones(), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!hydrated) return <PageSkeleton />;

  const move = (i: number, dir: -1 | 1) => {
    const w = [...settings.widgets];
    const j = i + dir;
    if (j < 0 || j >= w.length) return;
    [w[i], w[j]] = [w[j], w[i]];
    setSettings({ widgets: w });
  };

  const exportData = () => {
    const s = useAppStore.getState();
    const payload = { app: "trading-companion", version: 1, exportedAt: new Date().toISOString(), settings: s.settings, ...Object.fromEntries(COLLECTIONS.map((c) => [c, s[c]])) };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `trading-companion-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (file: File) => {
    try {
      const json = JSON.parse(await file.text());
      if (json?.app !== "trading-companion") throw new Error("El archivo no es una copia de Trading Companion.");
      const st = useAppStore.getState();
      for (const c of COLLECTIONS) if (json[c]) st.applyRemote(c, Object.values(json[c]) as never);
      if (json.settings) setSettings({ ...json.settings });
      st.markAllPending();
      toast.success("Datos importados");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo importar");
    }
  };

  const toggleNotifications = async (v: boolean) => {
    if (!v) return setSettings({ notifications: false });
    const p = await requestNotificationPermission();
    if (p === "granted") {
      setSettings({ notifications: true });
      void notify("Notificaciones activadas", "Te avisaremos de sesiones y recordatorios.");
    } else toast.error(p === "unsupported" ? "Este navegador no soporta notificaciones." : "Permiso denegado en el navegador.");
  };

  const signOut = async () => {
    await getSupabase()?.auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div>
      <PageHeader eyebrow="Configuración" title="Preferencias" description="Personaliza tu centro de control." />
      <div className="grid gap-4 xl:grid-cols-2">
        <GlassPanel>
          <PanelHeader title="Perfil" icon={<User />} />
          <div className="space-y-4">
            <Field label="Nombre para el saludo">
              <Input value={settings.displayName} onChange={(e) => setSettings({ displayName: e.target.value.slice(0, 40) })} placeholder="Tu nombre" />
            </Field>
            <Field label="Zona horaria" hint={`Detectada en este dispositivo: ${browserTimezone()}`}>
              <Select value={settings.timezone} onChange={(e) => setSettings({ timezone: e.target.value })}>
                {!zones.includes(settings.timezone) && <option value={settings.timezone}>{settings.timezone}</option>}
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="La semana empieza en">
              <Segmented<"1" | "0">
                value={String(settings.weekStartsOn) as "1" | "0"}
                onChange={(v) => setSettings({ weekStartsOn: Number(v) as 0 | 1 })}
                options={[
                  { value: "1", label: "Lunes" },
                  { value: "0", label: "Domingo" },
                ]}
              />
            </Field>
          </div>
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Apariencia" icon={<Palette />} />
          <div className="space-y-4">
            <Field label="Tema">
              <Segmented<"carbon" | "midnight">
                value={settings.theme}
                onChange={(v) => setSettings({ theme: v })}
                options={[
                  { value: "carbon", label: "Carbón" },
                  { value: "midnight", label: "Midnight" },
                ]}
              />
            </Field>
            <Field label="Color de acento">
              <div className="flex gap-3">
                {(["blue", "emerald", "cyan", "violet", "orange"] as AccentName[]).map((c) => (
                  <button
                    key={c}
                    onClick={() => setSettings({ accent: c })}
                    aria-pressed={settings.accent === c}
                    aria-label={c}
                    className={cn("size-9 rounded-full ring-offset-2 ring-offset-bg-2 transition", ACCENT_DOT[c], settings.accent === c ? "ring-2 ring-white/80 scale-110" : "opacity-60 hover:opacity-100")}
                  />
                ))}
              </div>
            </Field>
            <Row title="Reducir animaciones" desc="También se respeta la preferencia del sistema">
              <Switch checked={settings.reduceMotion} onCheckedChange={(v) => setSettings({ reduceMotion: v })} aria-label="Reducir animaciones" />
            </Row>
            <Row title="Tour de bienvenida" desc="Recorrido guiado por las secciones principales">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSettings({ tourDone: false });
                  router.push("/app");
                }}
              >
                <Compass /> Ver de nuevo
              </Button>
            </Row>
          </div>
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Notificaciones" icon={<Bell />} />
          <Row title="Notificaciones del sistema" desc="Sesiones y recordatorios mientras la app está abierta o en segundo plano">
            <Switch checked={settings.notifications} onCheckedChange={toggleNotifications} aria-label="Notificaciones" />
          </Row>
          <Row title="Duración del bloque de foco" desc="Focus Mode">
            <Select value={settings.focusMinutes} onChange={(e) => setSettings({ focusMinutes: Number(e.target.value) })} className="w-28">
              {[15, 25, 30, 45, 50, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </Select>
          </Row>
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Widgets del inicio" icon={<LayoutGrid />} subtitle="Visibilidad y orden en «Tu día»" />
          <ul className="divide-y divide-white/5">
            {settings.widgets.map((w, i) => (
              <li key={w.id} className="flex items-center gap-2 py-2">
                <Switch checked={w.visible} onCheckedChange={(v) => setSettings({ widgets: settings.widgets.map((x) => (x.id === w.id ? { ...x, visible: v } : x)) })} aria-label={`Mostrar ${WIDGET_META[w.id].label}`} />
                <span className={cn("flex-1 text-sm", !w.visible && "text-muted")}>{WIDGET_META[w.id].label}</span>
                <Button size="icon-sm" variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </Button>
                <Button size="icon-sm" variant="ghost" aria-label="Bajar" disabled={i === settings.widgets.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </Button>
              </li>
            ))}
          </ul>
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Widget Studio" icon={<AppWindow />} subtitle="Widgets para pantalla de inicio y escritorio" />
          <p className="mb-3 text-sm text-muted">Sesión, tareas, foco, regla del día y notas fuera de la app: vista previa, personalización e instrucciones según tu dispositivo.</p>
          <Button asChild size="sm" variant="primary">
            <Link href="/app/settings/widgets">
              Abrir Widget Studio <ChevronRight />
            </Link>
          </Button>
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Cuenta y sincronización" icon={<Cloud />} />
          {sync.mode === "cloud" ? (
            <>
              <Row title={sync.email ?? "Sesión iniciada"} desc={sync.lastSyncedAt ? `Última sincronización ${new Date(sync.lastSyncedAt).toLocaleTimeString()}` : "Sincronizando…"}>
                <Button size="sm" variant="outline" onClick={signOut}>
                  <LogOut /> Cerrar sesión
                </Button>
              </Row>
              {sync.error && <p className="text-xs text-orange">Último error: {sync.error}</p>}
            </>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-muted">Estás en <span className="text-fg">modo local</span>: tus datos viven sólo en este dispositivo.</p>
              {isSupabaseConfigured ? (
                <Button asChild size="sm" variant="primary">
                  <Link href="/login">Iniciar sesión para sincronizar</Link>
                </Button>
              ) : (
                <p className="text-xs text-muted">La sincronización entre dispositivos se activa al configurar Supabase en el servidor (ver README).</p>
              )}
            </div>
          )}
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Datos" icon={<Database />} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={exportData}>
              <Download /> Exportar JSON
            </Button>
            <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload /> Importar
            </Button>
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])} />
            <Button size="sm" variant="danger" onClick={() => setConfirmReset(true)}>
              <Trash2 /> Borrar datos locales
            </Button>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
            <SlidersHorizontal className="size-3" /> Exporta una copia antes de borrar o cambiar de dispositivo.
          </p>
        </GlassPanel>
      </div>

      <Dialog open={confirmReset} onOpenChange={setConfirmReset}>
        {confirmReset && (
          <DialogContent title="¿Borrar todos los datos locales?" description="Se eliminarán tareas, reglas, notas, sesiones y ajustes de este dispositivo.">
            <p className="text-sm text-muted">{sync.mode === "cloud" ? "Los datos en la nube no se borran; se volverán a descargar." : "Esta acción no se puede deshacer."}</p>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirmReset(false)}>
                Cancelar
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  useAppStore.getState().resetAll();
                  localStorage.removeItem("trading-companion-chat");
                  localStorage.removeItem("tc-owner");
                  Object.keys(localStorage).filter((k) => k.startsWith("tc-last-pull")).forEach((k) => localStorage.removeItem(k));
                  setConfirmReset(false);
                  router.push("/app");
                }}
              >
                Borrar todo
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
