"use client";

import Link from "next/link";
import { Timer, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useNow } from "@/lib/store/hooks";
import { formatCountdown, formatTime, sessionState, dayKey } from "@/lib/time";
import { WidgetFrame } from "../widget-frame";
import { EmptyState } from "@/components/ui/panel";
import { Button } from "@/components/ui/button";
import { ACCENT_RGB } from "@/components/ui/badge";

export function NextSessionWidget() {
  const sessions = useCollection("sessions");
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(1000);

  const ranked = now
    ? sessions
        .filter((s) => s.enabled)
        .map((s) => ({ s, st: sessionState(s, now) }))
        .filter((x) => x.st.kind !== "none")
        .sort((a, b) => {
          const ka = a.st.kind === "open" ? -1 : a.st.kind === "upcoming" ? a.st.msUntil : Infinity;
          const kb = b.st.kind === "open" ? -1 : b.st.kind === "upcoming" ? b.st.msUntil : Infinity;
          return ka - kb;
        })
    : [];
  const top = ranked[0];

  return (
    <WidgetFrame title="Próxima sesión" icon={<Timer />} href="/app/sessions">
      {!sessions.length ? (
        <EmptyState
          compact
          icon={<Timer />}
          title="Sin sesiones configuradas"
          description="Define tus horarios de mercado para ver la cuenta regresiva."
          action={
            <Button asChild size="sm" variant="outline">
              <Link href="/app/sessions">
                <Plus /> Configurar sesión
              </Link>
            </Button>
          }
        />
      ) : !top || !now ? (
        <EmptyState compact icon={<Timer />} title={now ? "Ninguna sesión activa próximamente" : "Calculando…"} />
      ) : (
        (() => {
          const { s, st } = top;
          const color = `rgb(${ACCENT_RGB[s.color]})`;
          const today = dayKey(now, s.timezone);
          const done = (s.checklistDone[today] ?? []).filter((id) => s.checklist.some((c) => c.id === id)).length;
          return (
            <div className="flex flex-1 flex-col justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="size-2 rounded-full pulse-dot" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
                  <p className="font-display text-lg font-semibold">{s.name}</p>
                  <span className="ml-auto text-xs text-muted">{st.kind === "open" ? "Abierta" : "Abre en"}</span>
                </div>
                <p className="mt-3 font-mono text-4xl font-semibold tracking-tight tabular-nums sm:text-[2.6rem]" style={{ color, textShadow: `0 0 28px ${color}` }}>
                  {st.kind === "open" ? formatCountdown(st.msLeft) : st.kind === "upcoming" ? formatCountdown(st.msUntil) : "--"}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {st.kind === "open" ? "restante · cierra " : "inicio "}
                  {st.kind !== "none" && formatTime(st.kind === "open" ? st.occurrence.end : st.occurrence.start, tz)} (tu hora)
                </p>
              </div>
              {st.kind === "open" && (
                <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                  <div className="h-full rounded-full transition-[width] duration-1000" style={{ width: `${st.progress * 100}%`, background: color, boxShadow: `0 0 12px ${color}` }} />
                </div>
              )}
              {ranked.length > 1 && (
                <ul className="space-y-1 border-t border-white/6 pt-3">
                  {ranked.slice(1, 3).map(({ s: o, st: ost }) => (
                    <li key={o.id} className="flex items-center gap-2 text-xs">
                      <span className="size-1.5 rounded-full" style={{ background: `rgb(${ACCENT_RGB[o.color]})` }} />
                      <span className="flex-1 truncate text-muted">{o.name}</span>
                      <span className="font-mono tabular-nums text-fg/80">
                        {ost.kind === "open" ? "abierta" : ost.kind === "upcoming" ? `en ${formatCountdown(ost.msUntil)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {s.checklist.length > 0 && (
                <Link href="/app/sessions" className="glass-inset flex items-center justify-between rounded-xl px-3 py-2 text-xs hover:border-white/15">
                  <span className="text-muted">Checklist pre-sesión</span>
                  <span className="font-mono font-medium tabular-nums">
                    {done}/{s.checklist.length}
                  </span>
                </Link>
              )}
            </div>
          );
        })()
      )}
    </WidgetFrame>
  );
}
