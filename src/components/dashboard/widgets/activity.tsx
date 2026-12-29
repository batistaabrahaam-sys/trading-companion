"use client";

import Link from "next/link";
import { useMemo } from "react";
import { History, CheckCircle2, ListPlus, StickyNote, ShieldCheck, NotebookPen, Clock3, Target } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { useCollection, useNow } from "@/lib/store/hooks";
import { dayKey } from "@/lib/time";
import { EmptyState } from "@/components/ui/panel";
import { WidgetFrame } from "../widget-frame";

type Ev = { id: string; at: number; icon: typeof History; text: string; href: string };

const rtf = new Intl.RelativeTimeFormat("es", { numeric: "auto" });
function ago(ms: number) {
  const m = Math.round(ms / 60000);
  if (m < 1) return "ahora";
  if (m < 60) return rtf.format(-m, "minute");
  const h = Math.round(m / 60);
  if (h < 24) return rtf.format(-h, "hour");
  return rtf.format(-Math.round(h / 24), "day");
}
const clip = (s: string, n = 48) => (s.length > n ? s.slice(0, n).trimEnd() + "…" : s);

/** Recent activity derived from the user's own records (no synthetic events). */
export function ActivityWidget() {
  const tasks = useCollection("tasks");
  const notes = useCollection("notes");
  const rules = useCollection("rules");
  const recaps = useCollection("recaps");
  const sessions = useCollection("sessions");
  const goals = useCollection("goals");
  const tz = useAppStore((s) => s.settings.timezone);
  const now = useNow(60_000);

  const events = useMemo(() => {
    const ev: Ev[] = [];
    const t = (iso: string) => Date.parse(iso);
    for (const x of tasks) {
      ev.push({ id: `tc-${x.id}`, at: t(x.createdAt), icon: ListPlus, text: `Nueva tarea · ${clip(x.title)}`, href: "/app/tasks" });
      if (x.completedAt) ev.push({ id: `td-${x.id}`, at: t(x.completedAt), icon: CheckCircle2, text: `Completaste · ${clip(x.title)}`, href: "/app/tasks" });
      else if (x.completions.length && x.completions.includes(dayKey(new Date(x.updatedAt), tz)))
        ev.push({ id: `tr-${x.id}`, at: t(x.updatedAt), icon: CheckCircle2, text: `Completaste · ${clip(x.title)}`, href: "/app/tasks" });
    }
    for (const n of notes) ev.push({ id: `n-${n.id}`, at: t(n.createdAt), icon: StickyNote, text: `Nota · ${clip(n.content.split("\n")[0])}`, href: "/app/notes" });
    for (const r of rules) ev.push({ id: `r-${r.id}`, at: t(r.createdAt), icon: ShieldCheck, text: `Nueva regla · ${clip(r.text)}`, href: "/app/rules" });
    for (const r of recaps) ev.push({ id: `rc-${r.id}`, at: t(r.updatedAt), icon: NotebookPen, text: "Recap de sesión guardado", href: "/app/recap" });
    for (const s of sessions) ev.push({ id: `s-${s.id}`, at: t(s.createdAt), icon: Clock3, text: `Sesión configurada · ${s.name}`, href: "/app/sessions" });
    for (const g of goals) if (g.done) ev.push({ id: `g-${g.id}`, at: t(g.updatedAt), icon: Target, text: `Objetivo cumplido · ${clip(g.text)}`, href: "/app/routines" });
    return ev.sort((a, b) => b.at - a.at).slice(0, 6);
  }, [tasks, notes, rules, recaps, sessions, goals, tz]);

  return (
    <WidgetFrame title="Actividad reciente" icon={<History />}>
      {!events.length ? (
        <EmptyState compact icon={<History />} title="Sin actividad todavía" description="Lo que hagas en la app (tareas, notas, reglas, recaps) aparecerá aquí." />
      ) : (
        <ol className="space-y-1">
          {events.map((e) => {
            const Icon = e.icon;
            return (
              <li key={e.id}>
                <Link href={e.href} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-white/[0.04]">
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg border border-white/8 bg-white/[0.03] text-accent">
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px]">{e.text}</span>
                  <span className="shrink-0 text-[11px] text-muted">{now ? ago(now.getTime() - e.at) : ""}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}
    </WidgetFrame>
  );
}
