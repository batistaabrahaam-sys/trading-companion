"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LineChart, ArrowDown, ArrowUp, Download, LogOut, Upload, Trash2, User, Bell, LayoutGrid, SlidersHorizontal, Database, Cloud, AppWindow, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/lib/store";
import { useHydrated } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { getSupabase } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { listTimezones, browserTimezone } from "@/lib/time";
import { PushStatusNote } from "./push-status";
import { checkPush, disablePush, usePush } from "@/lib/notifications/push";
import { requestNotificationPermission, notify } from "@/lib/notifications/engine";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Field, Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { WIDGET_META } from "@/components/dashboard/dashboard";
import { WhatsNewButton } from "@/components/onboarding/whats-new";
import { TRADING_WIDGETS } from "@/lib/trading-mode";
import { AdminCard } from "@/components/modules/admin/admin-link";
import { RoleBadge } from "@/components/role-badge";
import { useMyRole } from "@/lib/roles";
import { TeamPromptsCard } from "@/components/modules/prompts/team-card";
import { DockCard } from "./dock-card";
import { AppearanceLinkCard } from "./appearance-link";
import { cn } from "@/lib/utils";
import { COLLECTIONS } from "@/types/domain";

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

  const role = useMyRole();
  const cloud = useSyncStatus((s) => s.mode === "cloud");
  // the choice is shared by all devices, but each one needs its own permission
  const push = usePush((s) => s.status);
  const needsPermission = push !== "unknown" && (typeof Notification === "undefined" || Notification.permission !== "granted");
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
      if (json?.app !== "trading-companion") throw new Error("El archivo no es una copia de Penguin Companion.");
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
      void notify("Notificaciones activadas", "Te avisaremos aunque la app esté cerrada.");
    } else if (p === "denied") toast.error("Las notificaciones están bloqueadas. Actívalas en los ajustes de tu navegador o teléfono.");
    else if (checkPush() === "install") toast.error("En iPhone, primero añade la app a tu pantalla de inicio.");
    else toast.error("Este navegador no soporta notificaciones.");
  };

  const signOut = async () => {
    await disablePush();
    await getSupabase()?.auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <div>
      <PageHeader eyebrow="Configuración" title="Preferencias" description="Personaliza tu centro de control." actions={<WhatsNewButton />} />
      <div className="grid gap-4 xl:grid-cols-2">
        <AppearanceLinkCard />
        <TeamPromptsCard />
        <AdminCard />
        <GlassPanel>
          <PanelHeader title="Trading" icon={<LineChart />} />
          <Row title="Mostrar opciones de trading" desc={settings.showTrading ? "Apágalo si no haces trading: se ocultan sesiones, reglas, recaps, días tradeados y todo lo relacionado." : "Oculto. Tus datos de trading siguen guardados y vuelven al activarlo."}>
            <Switch checked={settings.showTrading} onCheckedChange={(v) => setSettings({ showTrading: v })} aria-label="Mostrar opciones de trading" />
          </Row>
        </GlassPanel>
        <GlassPanel>
          <PanelHeader title="Perfil" icon={<User />} />
          <div className="space-y-4">
            {role && (
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm">Tipo de usuario</span>
                  <RoleBadge role={role} />
                </div>
                <p className="mt-1.5 text-[11px] text-muted">El equipo fundador ve tu nombre, cuándo usaste la app y cuánto usas cada sección. Nunca lo que escribes, tu correo, tus pesos ni tus ganancias.</p>
              </div>
            )}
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
            <Field group label="La semana empieza en">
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
          <PanelHeader title="Notificaciones" icon={<Bell />} />
          <Row title="Notificaciones del sistema" desc={
              cloud
                ? `${settings.showTrading ? "Sesiones, recordatorios" : "Recordatorios"} y mensajes, aunque la app esté cerrada`
                : `${settings.showTrading ? "Sesiones y recordatorios" : "Recordatorios"} mientras la app está abierta. Inicia sesión para recibirlos con la app cerrada`
            }>
            <Switch checked={settings.notifications && !needsPermission} onCheckedChange={toggleNotifications} aria-label="Notificaciones" />
          </Row>
          <PushStatusNote />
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

        <DockCard />

        <GlassPanel>
          <PanelHeader title="Widgets del inicio" icon={<LayoutGrid />} subtitle="Visibilidad y orden en «Tu día»" />
          <ul className="divide-y divide-white/5">
            {settings.widgets.map((w, i) => (!settings.showTrading && TRADING_WIDGETS.includes(w.id) ? null : (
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
            )))}
          </ul>
        </GlassPanel>

        <GlassPanel>
          <PanelHeader title="Widget Studio" icon={<AppWindow />} subtitle="Widgets para pantalla de inicio y escritorio" />
          <p className="mb-3 text-sm text-muted">{settings.showTrading ? "Sesión, tareas, foco, regla del día y notas" : "Tareas, foco y notas"} fuera de la app: vista previa, personalización e instrucciones según tu dispositivo.</p>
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
            <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = ""; // the same file can be chosen again
              if (file) void importData(file);
            }} />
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
                  Object.keys(localStorage).filter((k) => k.startsWith("tc-last-pull") || k.startsWith("tc-pull-cursor")).forEach((k) => localStorage.removeItem(k));
                  // start again from zero, so an account downloads everything
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload on purpose
                  window.location.assign("/app");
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
