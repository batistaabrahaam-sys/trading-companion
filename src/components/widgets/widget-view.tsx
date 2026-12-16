"use client";

import { Timer, ListChecks, Crosshair, ShieldCheck, StickyNote, Play, Pause, RotateCcw, Shuffle, ArrowUpRight, Check } from "lucide-react";
import { formatCountdown, formatTime } from "@/lib/time";
import { ACCENT_RGB } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { StudioWidgetKind, WidgetSurface } from "@/lib/widgets/config";
import { WIDGET_INFO } from "@/lib/widgets/config";
import type { WidgetSnapshot } from "@/lib/widgets/snapshot";

export interface WidgetActions {
  open?: (href: string) => void;
  nextRule?: () => void;
  focusStart?: () => void;
  focusPause?: () => void;
  focusReset?: () => void;
}

const ICON = { session: Timer, tasks: ListChecks, focus: Crosshair, rule: ShieldCheck, note: StickyNote } as const;
const TITLE: Record<StudioWidgetKind, string> = { session: "Sesión", tasks: "Tareas", focus: "Focus", rule: "Regla del día", note: "Quick Note" };

const SURFACE: Record<WidgetSurface, string> = {
  glass: "glass",
  solid: "rounded-[22px] border border-white/10 bg-[#0c0f12] shadow-[0_18px_50px_-20px_rgb(0_0_0/0.8)]",
  minimal: "rounded-[22px] border border-white/[0.06] bg-transparent",
};

function fmtElapsed(ms: number) {
  return formatCountdown(ms).replace(/^00:/, "");
}

export function WidgetView({
  kind,
  snap,
  now,
  actions,
  className,
}: {
  kind: StudioWidgetKind;
  snap: WidgetSnapshot | null;
  now: Date | null;
  actions?: WidgetActions;
  className?: string;
}) {
  const data = snap?.widgets[kind];
  const disabled = snap?.disabled.includes(kind);
  const accent = data?.accent ?? snap?.appAccent ?? "emerald";
  const surface = data?.surface ?? "glass";
  const Icon = ICON[kind];
  const open = actions?.open;

  return (
    <div
      data-accent={accent}
      data-widget={kind}
      className={cn("relative flex h-full min-h-[168px] w-full flex-col overflow-hidden p-4 text-fg", SURFACE[surface], className)}
    >
      {surface !== "minimal" && <div aria-hidden className="pointer-events-none absolute -top-16 -right-10 size-40 rounded-full bg-accent/15 blur-3xl" />}
      <header className="relative mb-3 flex items-center gap-2">
        <span className="grid size-6 place-items-center rounded-md border border-white/8 bg-white/[0.04] text-accent [&_svg]:size-3.5">
          <Icon />
        </span>
        <p className="flex-1 truncate text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">{TITLE[kind]}</p>
        {open && (
          <button onClick={() => open(WIDGET_INFO[kind].href)} aria-label={`Abrir ${WIDGET_INFO[kind].name}`} className="grid size-6 place-items-center rounded-md text-muted hover:bg-white/5 hover:text-fg [&_svg]:size-3.5">
            <ArrowUpRight />
          </button>
        )}
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {!snap || !now ? (
          <div className="space-y-2" aria-busy="true">
            <div className="skeleton h-6 w-3/4" />
            <div className="skeleton h-4 w-1/2" />
          </div>
        ) : disabled || !data ? (
          <p className="text-xs text-muted">Widget desactivado en Widget Studio.</p>
        ) : (
          <Body kind={kind} snap={snap} now={now} actions={actions} />
        )}
      </div>
    </div>
  );
}

function Body({ kind, snap, now, actions }: { kind: StudioWidgetKind; snap: WidgetSnapshot; now: Date; actions?: WidgetActions }) {
  const w = snap.widgets;
  const t = now.getTime();

  if (kind === "session" && w.session) {
    const s = w.session;
    if (!s.configured) return <Empty text="Sin sesiones configuradas." hint="Créalas en Session Planner." />;
    if (!s.current) return <Empty text="Ninguna sesión activa próximamente." />;
    const c = s.current;
    const open = c.state === "open" && t < Date.parse(c.endsAt);
    const ms = open ? Date.parse(c.endsAt) - t : Math.max(0, Date.parse(c.startsAt) - t);
    const color = `rgb(${ACCENT_RGB[c.color]})`;
    return (
      <div className="flex flex-1 flex-col justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="size-2 shrink-0 rounded-full" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
            <p className="truncate font-display text-[15px] font-semibold">{c.name}</p>
            <span className="ml-auto shrink-0 text-[11px] text-muted">{open ? "Abierta" : "Abre en"}</span>
          </div>
          {s.showCountdown && (
            <p className="mt-1.5 font-mono text-3xl font-semibold tracking-tight tabular-nums" style={{ color, textShadow: `0 0 24px ${color}` }}>
              {formatCountdown(ms)}
            </p>
          )}
          <p className="mt-0.5 text-[11px] text-muted">
            {open ? `Cierra ${c.localEnd}` : `Inicio ${c.localStart}`} (tu hora)
          </p>
        </div>
        <div className="flex items-end justify-between gap-2">
          {s.upcoming.length > 0 ? (
            <ul className="min-w-0 space-y-0.5">
              {s.upcoming.map((u) => (
                <li key={u.name + u.startsAt} className="flex items-center gap-1.5 text-[11px] text-muted">
                  <span className="size-1.5 shrink-0 rounded-full" style={{ background: `rgb(${ACCENT_RGB[u.color]})` }} />
                  <span className="truncate">{u.name}</span>
                  <span className="font-mono text-fg/70">{u.state === "open" ? "abierta" : u.localStart}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span />
          )}
          {s.showLocalTime && <p className="shrink-0 font-mono text-sm text-fg/80 tabular-nums">{formatTime(now, snap.timezone)}</p>}
        </div>
      </div>
    );
  }

  if (kind === "tasks" && w.tasks) {
    const k = w.tasks;
    const total = k.pending + k.done;
    if (!total) return <Empty text="Sin tareas para hoy." hint="Añádelas en Task Manager." />;
    return (
      <div className="flex flex-1 flex-col gap-2.5">
        <div className="flex items-baseline gap-3">
          <p className="font-mono text-3xl font-semibold tabular-nums">{k.pending}</p>
          <p className="text-xs text-muted">pendientes</p>
          <p className="ml-auto flex items-center gap-1 text-xs text-accent">
            <Check className="size-3.5" /> {k.done}/{total}
          </p>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-accent" style={{ width: `${(k.done / total) * 100}%` }} />
        </div>
        <ul className="space-y-1">
          {k.items.map((i) => (
            <li key={i.id} className={cn("flex items-center gap-2 text-[13px]", i.done && "text-muted line-through")}>
              <span className={cn("size-1.5 shrink-0 rounded-full", i.done ? "bg-white/20" : i.priority === "high" ? "bg-danger" : i.priority === "medium" ? "bg-orange" : "bg-emerald")} />
              <span className="truncate">{i.title}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (kind === "focus" && w.focus) {
    const f = w.focus;
    if (!f.timer) return <Empty text="El temporizador vive en el dispositivo donde lo iniciaste." />;
    const ft = f.timer;
    const left = ft.endAt ? Math.max(0, ft.endAt - t) : ft.leftMs;
    const status = ft.endAt ? (left === 0 ? "done" : "running") : ft.status;
    const elapsed = Math.max(0, ft.totalMs - left);
    const label = { running: "En foco", paused: "En pausa", idle: "Listo", done: "Completado" }[status];
    return (
      <div className="flex flex-1 flex-col justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className={cn("size-2 rounded-full", status === "running" ? "bg-accent pulse-dot" : "bg-white/25")} />
            <p className="text-[13px]">{label}</p>
            <span className="ml-auto text-[11px] text-muted">{ft.minutes} min</span>
          </div>
          <p className="mt-1.5 font-mono text-3xl font-semibold tabular-nums text-glow">{fmtElapsed(left)}</p>
          {f.showElapsed && <p className="text-[11px] text-muted">Transcurrido {fmtElapsed(elapsed)}</p>}
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
            <div className="h-full rounded-full bg-accent" style={{ width: `${ft.totalMs ? (elapsed / ft.totalMs) * 100 : 0}%` }} />
          </div>
          {actions?.focusStart && (
            <>
              <IconBtn label="Reiniciar" onClick={actions.focusReset}>
                <RotateCcw />
              </IconBtn>
              <IconBtn label={status === "running" ? "Pausar" : "Empezar"} onClick={status === "running" ? actions.focusPause : actions.focusStart} primary>
                {status === "running" ? <Pause /> : <Play />}
              </IconBtn>
            </>
          )}
        </div>
      </div>
    );
  }

  if (kind === "rule" && w.rule) {
    const r = w.rule;
    if (!r.rule) return <Empty text="Aún no tienes reglas." hint="Guárdalas en Rule Keeper." />;
    return (
      <div className="flex flex-1 flex-col justify-between gap-2">
        <blockquote className="relative line-clamp-4 pl-3 font-display text-[15px] leading-snug font-medium">
          <span className="absolute top-0 bottom-0 left-0 w-0.5 rounded-full bg-accent" />
          {r.rule.text}
        </blockquote>
        <div className="flex items-center gap-2">
          {r.showCategory && <span className="truncate rounded-full border border-accent/25 bg-accent/10 px-2 py-0.5 text-[10px] text-accent">{r.rule.category}</span>}
          <span className="text-[10px] text-muted">{r.mode === "fixed" ? "Fijada" : "Rota cada día"}</span>
          {actions?.nextRule && r.pool.length > 1 && (
            <IconBtn label="Cambiar regla" onClick={actions.nextRule} className="ml-auto">
              <Shuffle />
            </IconBtn>
          )}
        </div>
      </div>
    );
  }

  if (kind === "note" && w.note) {
    const n = w.note;
    if (!n.note) return <Empty text="Sin notas guardadas." hint="Captura una en Quick Notes." />;
    return (
      <div className="flex flex-1 flex-col justify-between gap-2">
        <p className="line-clamp-5 text-[13px] leading-relaxed whitespace-pre-line">{n.note.content}</p>
        <div className="flex flex-wrap items-center gap-1">
          {n.showTags &&
            n.note.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-muted">
                #{tag}
              </span>
            ))}
          <span className="ml-auto text-[10px] text-muted">{n.mode === "fixed" ? "Fijada" : "Más reciente"}</span>
        </div>
      </div>
    );
  }
  return null;
}

function Empty({ text, hint }: { text: string; hint?: string }) {
  return (
    <div className="flex flex-1 flex-col justify-center">
      <p className="text-[13px] text-fg/85">{text}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted">{hint}</p>}
    </div>
  );
}

function IconBtn({ label, onClick, children, primary, className }: { label: string; onClick?: () => void; children: React.ReactNode; primary?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-lg transition [&_svg]:size-3.5",
        primary ? "bg-accent text-black hover:brightness-110" : "border border-white/10 text-muted hover:text-fg",
        className,
      )}
    >
      {children}
    </button>
  );
}
