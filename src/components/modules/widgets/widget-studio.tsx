"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  Monitor,
  PictureInPicture2,
  Smartphone,
  SlidersHorizontal,
  Download,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  CircleDashed,
  XCircle,
  ExternalLink,
  BookOpen,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useHydrated, useNow, useShowTrading } from "@/lib/store/hooks";
import { useWidgetSnapshot } from "@/lib/widgets/use-snapshot";
import { useWidgetActions } from "@/lib/widgets/actions";
import { publishSnapshot, WIDGET_CACHE } from "@/lib/widgets/bridge";
import { STUDIO_KINDS, WIDGET_INFO, type StudioWidgetKind, type WidgetStudioConfig, type WidgetSurface } from "@/lib/widgets/config";
import { BROWSER_LABEL, OS_LABEL, useBoardStatus, useInstallPrompt, usePlatform, type OS } from "@/lib/widgets/platform";
import { LEVEL_LABEL, SUPPORT, type SupportLevel } from "@/lib/widgets/support";
import { openFloating, useFloatingKind, closeFloating } from "@/components/widgets/floating-host";
import { WidgetView } from "@/components/widgets/widget-view";
import { PageHeader } from "@/components/shell/page-header";
import { GlassPanel, PageSkeleton, PanelHeader } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Segmented } from "@/components/ui/segmented";
import { Field, Select } from "@/components/ui/input";
import { Badge, ACCENT_DOT, type Tone } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { AccentName } from "@/types/domain";

const LEVEL_TONE: Record<SupportLevel, Tone> = { web: "emerald", experimental: "cyan", alternative: "neutral", native: "orange" };

function Row({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm">{title}</p>
        {desc && <p className="text-xs text-muted">{desc}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-1.5">
      <span className="text-xs font-medium tracking-wide text-muted">{label}</span>
      {children}
    </div>
  );
}

function Capability({ ok, label, detail }: { ok: boolean | null; label: string; detail: string }) {
  const Icon = ok === null ? CircleDashed : ok ? CheckCircle2 : XCircle;
  return (
    <li className="glass-inset flex items-start gap-2.5 rounded-xl p-3">
      <Icon className={cn("mt-0.5 size-4 shrink-0", ok === null ? "text-muted" : ok ? "text-emerald" : "text-muted")} />
      <div className="min-w-0">
        <p className="text-[13px] font-medium">{label}</p>
        <p className="text-[11px] leading-snug text-muted">{detail}</p>
      </div>
    </li>
  );
}

export function WidgetStudio() {
  const trading = useShowTrading();
  const hydrated = useHydrated();
  const studio = useAppStore((s) => s.settings.widgetStudio);
  const setSettings = useAppStore((s) => s.setSettings);
  const now = useNow(1000);
  const snap = useWidgetSnapshot(hydrated ? now : null);
  const actions = useWidgetActions(snap);
  const platform = usePlatform();
  const install = useInstallPrompt();
  const { status: board, refresh: refreshBoard } = useBoardStatus();
  const floatingKind = useFloatingKind();
  const [editing, setEditing] = useState<StudioWidgetKind | null>(null);
  const [guide, setGuide] = useState<OS | null>(null);

  if (!hydrated) return <PageSkeleton />;

  const patch = <K extends StudioWidgetKind>(kind: K, p: Partial<WidgetStudioConfig[K]>) =>
    setSettings({ widgetStudio: { ...studio, [kind]: { ...studio[kind], ...p } } });

  const os = platform?.os ?? "other";
  const guideOs = (guide ?? (os === "linux" || os === "other" ? "windows" : os)) as keyof typeof SUPPORT;
  const boardCapable = os === "windows" && platform?.browser === "edge";
  const installedOn = (k: StudioWidgetKind) => board?.installed[k] ?? 0;

  const floating = async (kind: StudioWidgetKind) => {
    try {
      if (floatingKind === kind) return closeFloating();
      await openFloating(kind);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo abrir la ventana flotante.");
    }
  };

  const refreshNow = async () => {
    const ok = await publishSnapshot().catch(() => false);
    refreshBoard();
    if (ok) toast.success("Datos de los widgets actualizados");
    else toast.error("Este navegador no permite guardar datos para widgets.");
  };

  const clearCache = async () => {
    if (typeof caches === "undefined") return;
    await caches.delete(WIDGET_CACHE);
    toast.success("Copia de datos de widgets eliminada de este dispositivo", { description: "Se volverá a crear al usar la app, salvo que desactives los widgets." });
  };

  return (
    <div>
      <PageHeader
        eyebrow="Ajustes"
        title="Widget Studio"
        description={`Lleva ${trading ? "tu sesión, tareas, foco, reglas y notas" : "tus tareas, foco y notas"} a la pantalla de inicio o al escritorio, con tus datos reales.`}
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link href="/app/settings">
              <ArrowLeft /> Ajustes
            </Link>
          </Button>
        }
      />

      {/* --------------------------- this device --------------------------- */}
      <GlassPanel className="mb-4">
        <PanelHeader
          title="Este dispositivo"
          icon={platform?.mobile ? <Smartphone /> : <Monitor />}
          subtitle={platform ? `${OS_LABEL[platform.os]} · ${BROWSER_LABEL[platform.browser]}` : "Detectando…"}
          action={
            install.available ? (
              <Button
                size="sm"
                variant="primary"
                onClick={async () => {
                  const r = await install.prompt();
                  if (r === "accepted") toast.success("Penguin Companion instalada");
                }}
              >
                <Download /> Instalar app
              </Button>
            ) : undefined
          }
        />
        <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <Capability
            ok={platform ? platform.standalone : null}
            label={platform?.standalone ? "Abierta como app instalada" : "Abierta en el navegador"}
            detail={platform?.standalone ? "Puedes usar los accesos directos del icono." : install.available ? "Pulsa «Instalar app» para tener icono propio." : "Instálala desde el menú del navegador."}
          />
          <Capability
            ok={board ? board.supported : boardCapable ? null : false}
            label="Widgets del sistema (Windows 11)"
            detail={
              board?.supported
                ? `Disponible. Widgets añadidos: ${STUDIO_KINDS.reduce((n, k) => n + installedOn(k), 0)}.`
                : !boardCapable
                  ? "Solo Microsoft Edge en Windows 11."
                  : board && !board.sw
                    ? "El servicio en segundo plano aún no está activo: recarga la página."
                    : "Instala la app desde Edge y ábrela como app para activarlos."
            }
          />
          <Capability
            ok={platform ? platform.floating : null}
            label="Widget flotante"
            detail={platform?.floating ? "Ventana siempre visible con datos en vivo." : "Necesita Chrome o Edge 116+ en ordenador."}
          />
          <Capability
            ok={platform ? os === "windows" : null}
            label="Widgets nativos"
            detail={
              os === "windows" ? "No hacen falta: usa el panel de Widgets." : os === "linux" || os === "other" ? "Sin panel de widgets compatible." : `${OS_LABEL[os]} exige una app nativa (no incluida).`
            }
          />
        </ul>
      </GlassPanel>

      {/* ----------------------------- widgets ----------------------------- */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {STUDIO_KINDS.filter((k) => trading || (k !== "session" && k !== "rule")).map((kind, i) => {
          const cfg = studio[kind];
          const n = installedOn(kind);
          return (
            <motion.div
              key={kind}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.04, duration: 0.35 }}
              className="glass flex flex-col gap-4 p-4"
              data-testid={`studio-${kind}`}
            >
              <div className={cn("h-52 transition-opacity", !cfg.enabled && "opacity-45")}>
                <WidgetView kind={kind} snap={snap} now={now} actions={actions} className="h-full" />
              </div>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-display text-[15px] font-semibold">{WIDGET_INFO[kind].name}</p>
                  <p className="text-xs text-muted">{WIDGET_INFO[kind].description}</p>
                </div>
                <Switch checked={cfg.enabled} onCheckedChange={(v) => patch(kind, { enabled: v })} aria-label={`Activar ${WIDGET_INFO[kind].name}`} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {n > 0 && <Badge tone="emerald">En el panel de Windows ×{n}</Badge>}
                {floatingKind === kind && <Badge tone="accent">Flotante abierto</Badge>}
                {!cfg.enabled && <Badge>Desactivado</Badge>}
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing(kind)} disabled={!cfg.enabled}>
                  <SlidersHorizontal /> Personalizar
                </Button>
                {platform?.floating && (
                  <Button size="sm" variant="ghost" onClick={() => floating(kind)} disabled={!cfg.enabled} aria-pressed={floatingKind === kind}>
                    <PictureInPicture2 /> {floatingKind === kind ? "Cerrar flotante" : "Flotante"}
                  </Button>
                )}
                <Button asChild size="sm" variant="ghost" className={cn(!cfg.enabled && "pointer-events-none opacity-45")}>
                  <Link href={`/w/${kind}`} aria-disabled={!cfg.enabled} tabIndex={cfg.enabled ? undefined : -1}>
                    <ExternalLink /> Vista compacta
                  </Link>
                </Button>
              </div>
            </motion.div>
          );
        })}

        {/* data & privacy */}
        <GlassPanel className="flex flex-col">
          <PanelHeader title="Datos y privacidad" icon={<ShieldCheck />} />
          <ul className="space-y-2 text-xs leading-relaxed text-muted">
            <li>Los widgets leen los mismos datos que la app. Nada de ejemplo.</li>
            <li>
              Dentro de la app y en la ventana flotante se actualizan en vivo. Los widgets del sistema muestran la <span className="text-fg">última copia</span> guardada al usar la app; el sistema decide cada cuánto se refrescan.
            </li>
            <li>La copia solo incluye los widgets activados, se guarda en este dispositivo y no se comparte con nadie.</li>
            <li>Las preferencias se guardan al instante y se sincronizan con tu cuenta si la sincronización está activa.</li>
          </ul>
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            <Button size="sm" variant="outline" onClick={refreshNow}>
              <RefreshCw /> Actualizar widgets ahora
            </Button>
            <Button size="sm" variant="ghost" onClick={clearCache}>
              Borrar copia local
            </Button>
          </div>
        </GlassPanel>
      </div>

      {/* --------------------------- install guide -------------------------- */}
      <GlassPanel className="mt-4">
        <PanelHeader title="Cómo instalarlos" icon={<BookOpen />} subtitle="Lo que cada sistema permite de verdad" />
        <Segmented<keyof typeof SUPPORT>
          value={guideOs}
          onChange={(v) => setGuide(v)}
          className="mb-4 w-full sm:w-auto"
          size="sm"
          options={(Object.keys(SUPPORT) as (keyof typeof SUPPORT)[]).map((k) => ({ value: k, label: SUPPORT[k].title }))}
        />
        <p className="mb-4 text-sm">{SUPPORT[guideOs].verdict}</p>
        <div className="grid gap-3 lg:grid-cols-3">
          {SUPPORT[guideOs].methods.map((m) => (
            <article key={m.id} className="glass-inset flex flex-col gap-2 rounded-xl p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-sm font-semibold">{m.title}</h3>
                <Badge tone={LEVEL_TONE[m.level]}>{LEVEL_LABEL[m.level]}</Badge>
              </div>
              <p className="text-xs text-muted">{m.summary}</p>
              <ol className="list-decimal space-y-1 pl-4 text-xs">
                {m.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
              {m.note && <p className="mt-1 text-[11px] leading-snug text-muted">{m.note}</p>}
            </article>
          ))}
        </div>
      </GlassPanel>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && (
          <DialogContent title={`Personalizar ${WIDGET_INFO[editing].name}`} description="Los cambios se guardan al instante." className="max-w-2xl">
            <Editor kind={editing} studio={studio} patch={patch} snapNode={<WidgetView kind={editing} snap={snap} now={now} actions={actions} className="h-full" />} />
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

function Editor({
  kind,
  studio,
  patch,
  snapNode,
}: {
  kind: StudioWidgetKind;
  studio: WidgetStudioConfig;
  patch: <K extends StudioWidgetKind>(kind: K, p: Partial<WidgetStudioConfig[K]>) => void;
  snapNode: React.ReactNode;
}) {
  const rules = useCollection("rules");
  const notes = useCollection("notes");
  const cfg = studio[kind];
  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="h-56 sm:sticky sm:top-0">{snapNode}</div>
      <div className="space-y-4">
        <Group label="Color">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => patch(kind, { accent: null })}
              aria-pressed={cfg.accent === null}
              className={cn("h-8 rounded-full border px-3 text-xs transition", cfg.accent === null ? "border-white/60 text-fg" : "border-white/10 text-muted hover:text-fg")}
            >
              Como la app
            </button>
            {(["blue", "emerald", "cyan", "violet", "orange"] as AccentName[]).map((c) => (
              <button
                key={c}
                onClick={() => patch(kind, { accent: c })}
                aria-pressed={cfg.accent === c}
                aria-label={`Color ${c}`}
                className={cn("size-8 rounded-full ring-offset-2 ring-offset-bg-2 transition", ACCENT_DOT[c], cfg.accent === c ? "scale-110 ring-2 ring-white/80" : "opacity-60 hover:opacity-100")}
              />
            ))}
          </div>
        </Group>
        <Group label="Apariencia">
          <Segmented<WidgetSurface>
            value={cfg.surface}
            onChange={(v) => patch(kind, { surface: v })}
            size="sm"
            options={[
              { value: "glass", label: "Cristal" },
              { value: "solid", label: "Sólido" },
              { value: "minimal", label: "Mínimo" },
            ]}
          />
        </Group>

        <div className="divide-y divide-white/5 border-t border-white/6">
          {kind === "session" && (
            <>
              <Row title="Cuenta regresiva">
                <Switch checked={studio.session.showCountdown} onCheckedChange={(v) => patch("session", { showCountdown: v })} aria-label="Cuenta regresiva" />
              </Row>
              <Row title="Hora local">
                <Switch checked={studio.session.showLocalTime} onCheckedChange={(v) => patch("session", { showLocalTime: v })} aria-label="Hora local" />
              </Row>
              <Row title="Siguientes sesiones">
                <Switch checked={studio.session.showUpcoming} onCheckedChange={(v) => patch("session", { showUpcoming: v })} aria-label="Siguientes sesiones" />
              </Row>
            </>
          )}
          {kind === "tasks" && (
            <>
              <Row title="Mostrar completadas">
                <Switch checked={studio.tasks.showCompleted} onCheckedChange={(v) => patch("tasks", { showCompleted: v })} aria-label="Mostrar completadas" />
              </Row>
              <Row title="Tareas visibles">
                <Segmented<"3" | "5">
                  size="sm"
                  value={String(studio.tasks.maxItems) as "3" | "5"}
                  onChange={(v) => patch("tasks", { maxItems: Number(v) as 3 | 5 })}
                  options={[
                    { value: "3", label: "3" },
                    { value: "5", label: "5" },
                  ]}
                />
              </Row>
            </>
          )}
          {kind === "focus" && (
            <Row title="Tiempo transcurrido">
              <Switch checked={studio.focus.showElapsed} onCheckedChange={(v) => patch("focus", { showElapsed: v })} aria-label="Tiempo transcurrido" />
            </Row>
          )}
          {kind === "rule" && (
            <>
              <div className="py-3">
                <Field label="Regla mostrada" hint={rules.length ? "Automática: rota cada día entre tus favoritas." : "Aún no tienes reglas guardadas."}>
                  <Select value={studio.rule.ruleId ?? ""} onChange={(e) => patch("rule", { ruleId: e.target.value || null })} aria-label="Regla mostrada">
                    <option value="">Automática (regla del día)</option>
                    {rules.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.text.length > 70 ? r.text.slice(0, 70) + "…" : r.text}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Row title="Mostrar categoría">
                <Switch checked={studio.rule.showCategory} onCheckedChange={(v) => patch("rule", { showCategory: v })} aria-label="Mostrar categoría" />
              </Row>
            </>
          )}
          {kind === "note" && (
            <>
              <div className="py-3">
                <Field label="Nota mostrada" hint={notes.length ? undefined : "Aún no tienes notas guardadas."}>
                  <Select value={studio.note.noteId ?? ""} onChange={(e) => patch("note", { noteId: e.target.value || null })} aria-label="Nota mostrada">
                    <option value="">La más reciente</option>
                    {notes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {(n.content.split("\n")[0] || "Nota").slice(0, 70)}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Row title="Mostrar etiquetas">
                <Switch checked={studio.note.showTags} onCheckedChange={(v) => patch("note", { showTags: v })} aria-label="Mostrar etiquetas" />
              </Row>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
