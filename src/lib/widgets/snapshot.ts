import type { AccentName, Note, Rule, Settings, Task, TradingSession } from "@/types/domain";
import { dayKey, formatTime, sessionState } from "@/lib/time";
import { isDoneOn, ruleOfDay, sortTasks, tasksForDay } from "@/lib/store/task-logic";
import type { FocusView } from "@/lib/focus/timer";
import type { StudioWidgetKind, WidgetStudioConfig, WidgetSurface } from "./config";

/**
 * WidgetSnapshot v1 — the single data contract every widget surface reads:
 * in-app previews, the floating window, the compact view, the Windows
 * Widgets Board (service worker) and, later, native Android/iOS/macOS widgets
 * (see docs/WIDGETS.md and /api/widgets/snapshot).
 *
 * Data minimisation: only enabled widgets are included, lists are capped and
 * note text is truncated.
 */
export const SNAPSHOT_VERSION = 1;

export interface SnapshotCommon {
  accent: AccentName;
  surface: WidgetSurface;
}

export interface SessionSnap extends SnapshotCommon {
  configured: boolean;
  current: null | {
    name: string;
    color: AccentName;
    state: "open" | "upcoming";
    startsAt: string;
    endsAt: string;
    localStart: string;
    localEnd: string;
  };
  upcoming: { name: string; color: AccentName; state: "open" | "upcoming"; startsAt: string; localStart: string }[];
  showLocalTime: boolean;
  showCountdown: boolean;
}

export interface TasksSnap extends SnapshotCommon {
  day: string;
  pending: number;
  done: number;
  items: { id: string; title: string; priority: Task["priority"]; done: boolean }[];
}

export interface FocusSnap extends SnapshotCommon {
  /** null when the timer lives on another device (server snapshot) */
  timer: (FocusView & { minutes: number }) | null;
  showElapsed: boolean;
}

export interface RuleSnap extends SnapshotCommon {
  mode: "auto" | "fixed";
  rule: { id: string; text: string; category: string } | null;
  /** small pool so a widget host can rotate without opening the app */
  pool: { id: string; text: string; category: string }[];
  showCategory: boolean;
}

export interface NoteSnap extends SnapshotCommon {
  mode: "latest" | "fixed";
  note: { id: string; content: string; tags: string[]; updatedAt: string; truncated: boolean } | null;
  showTags: boolean;
}

export interface WidgetSnapshot {
  v: typeof SNAPSHOT_VERSION;
  generatedAt: string;
  timezone: string;
  appAccent: AccentName;
  widgets: Partial<{
    session: SessionSnap;
    tasks: TasksSnap;
    focus: FocusSnap;
    rule: RuleSnap;
    note: NoteSnap;
  }>;
  /** kinds the user switched off in Widget Studio */
  disabled: StudioWidgetKind[];
}

export interface SnapshotInput {
  settings: Settings;
  tasks: Task[];
  rules: Rule[];
  notes: Note[];
  sessions: TradingSession[];
  focus: FocusView | null;
  now: Date;
}

const NOTE_MAX = 280;

export function rankSessions(sessions: TradingSession[], now: Date) {
  return sessions
    .filter((s) => s.enabled)
    .map((s) => ({ s, st: sessionState(s, now) }))
    .filter((x) => x.st.kind !== "none")
    .sort((a, b) => {
      const ka = a.st.kind === "open" ? -1 : a.st.kind === "upcoming" ? a.st.msUntil : Infinity;
      const kb = b.st.kind === "open" ? -1 : b.st.kind === "upcoming" ? b.st.msUntil : Infinity;
      return ka - kb;
    });
}

export function buildSnapshot(input: SnapshotInput): WidgetSnapshot {
  const { settings, now } = input;
  const cfg: WidgetStudioConfig = settings.widgetStudio;
  const tz = settings.timezone;
  const common = (k: StudioWidgetKind): SnapshotCommon => ({ accent: cfg[k].accent ?? settings.accent, surface: cfg[k].surface });
  const out: WidgetSnapshot = {
    v: SNAPSHOT_VERSION,
    generatedAt: now.toISOString(),
    timezone: tz,
    appAccent: settings.accent,
    widgets: {},
    disabled: (Object.keys(cfg) as StudioWidgetKind[]).filter((k) => !cfg[k].enabled),
  };

  if (cfg.session.enabled) {
    const ranked = rankSessions(input.sessions, now);
    const toItem = ({ s, st }: (typeof ranked)[number]) => {
      if (st.kind === "none") return null;
      return {
        name: s.name,
        color: s.color,
        state: st.kind,
        startsAt: st.occurrence.start.toISOString(),
        endsAt: st.occurrence.end.toISOString(),
        localStart: formatTime(st.occurrence.start, tz),
        localEnd: formatTime(st.occurrence.end, tz),
      };
    };
    out.widgets.session = {
      ...common("session"),
      configured: input.sessions.length > 0,
      current: ranked[0] ? toItem(ranked[0]) : null,
      upcoming: cfg.session.showUpcoming
        ? ranked
            .slice(1, 3)
            .map(toItem)
            .filter((x) => x !== null)
            .map(({ name, color, state, startsAt, localStart }) => ({ name, color, state, startsAt, localStart }))
        : [],
      showLocalTime: cfg.session.showLocalTime,
      showCountdown: cfg.session.showCountdown,
    };
  }

  if (cfg.tasks.enabled) {
    const day = dayKey(now, tz);
    const ws = input.settings.weekStartsOn;
    const list = sortTasks(tasksForDay(input.tasks, day, tz, ws), day, ws);
    const done = list.filter((t) => isDoneOn(t, day, ws));
    const visible = cfg.tasks.showCompleted ? list : list.filter((t) => !isDoneOn(t, day, ws));
    out.widgets.tasks = {
      ...common("tasks"),
      day,
      pending: list.length - done.length,
      done: done.length,
      items: visible.slice(0, cfg.tasks.maxItems).map((t) => ({ id: t.id, title: t.title, priority: t.priority, done: isDoneOn(t, day, ws) })),
    };
  }

  if (cfg.focus.enabled) {
    out.widgets.focus = {
      ...common("focus"),
      timer: input.focus ? { ...input.focus, minutes: settings.focusMinutes } : null,
      showElapsed: cfg.focus.showElapsed,
    };
  }

  if (cfg.rule.enabled) {
    const rules = input.rules.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const fixed = cfg.rule.ruleId ? rules.find((r) => r.id === cfg.rule.ruleId) : undefined;
    const pick = fixed ?? ruleOfDay(rules, dayKey(now, tz));
    const favs = rules.filter((r) => r.favorite);
    const pool = (favs.length ? favs : rules).slice(0, 12);
    const slim = (r: Rule) => ({ id: r.id, text: r.text, category: r.category });
    out.widgets.rule = {
      ...common("rule"),
      mode: fixed ? "fixed" : "auto",
      rule: pick ? slim(pick) : null,
      pool: pool.map(slim),
      showCategory: cfg.rule.showCategory,
    };
  }

  if (cfg.note.enabled) {
    const fixed = cfg.note.noteId ? input.notes.find((n) => n.id === cfg.note.noteId) : undefined;
    const latest = input.notes.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    const n = fixed ?? latest;
    out.widgets.note = {
      ...common("note"),
      mode: fixed ? "fixed" : "latest",
      note: n
        ? {
            id: n.id,
            content: n.content.length > NOTE_MAX ? n.content.slice(0, NOTE_MAX).trimEnd() + "…" : n.content,
            tags: n.tags.slice(0, 4),
            updatedAt: n.updatedAt,
            truncated: n.content.length > NOTE_MAX,
          }
        : null,
      showTags: cfg.note.showTags,
    };
  }

  return out;
}
