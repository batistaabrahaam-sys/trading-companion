"use client";

import { Globe2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useNow } from "@/lib/store/hooks";
import { formatTime, sessionState } from "@/lib/time";
import { WidgetFrame } from "../widget-frame";
import { EmptyState } from "@/components/ui/panel";
import { ACCENT_RGB } from "@/components/ui/badge";

export function SessionClocksWidget() {
  const sessions = useCollection("sessions").filter((s) => s.enabled);
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(1000);
  return (
    <WidgetFrame title="Relojes de sesiones" icon={<Globe2 />} href="/app/sessions" subtitle={tz.replace(/_/g, " ")}>
      <div className="glass-inset mb-3 flex items-baseline justify-between rounded-xl px-3.5 py-2.5">
        <span className="text-xs text-muted">Tu hora</span>
        <span className="font-mono text-xl font-semibold tabular-nums">{now ? formatTime(now, tz, true) : "--:--:--"}</span>
      </div>
      {!sessions.length ? (
        <EmptyState compact title="Añade sesiones para ver sus relojes" />
      ) : (
        <ul className="space-y-1.5">
          {sessions.map((s) => {
            const st = now ? sessionState(s, now) : { kind: "none" as const };
            const open = st.kind === "open";
            const color = `rgb(${ACCENT_RGB[s.color]})`;
            return (
              <li key={s.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
                <span className="size-2 shrink-0 rounded-full" style={{ background: open ? color : "rgb(255 255 255 / 0.18)", boxShadow: open ? `0 0 10px ${color}` : undefined }} />
                <span className="min-w-0 flex-1 truncate text-sm">{s.name}</span>
                <span className={open ? "text-[11px] font-medium" : "text-[11px] text-muted"} style={open ? { color } : undefined}>
                  {open ? "Abierta" : "Cerrada"}
                </span>
                <span className="w-14 text-right font-mono text-sm tabular-nums text-fg/90">{now ? formatTime(now, s.timezone) : "--:--"}</span>
              </li>
            );
          })}
        </ul>
      )}
    </WidgetFrame>
  );
}
