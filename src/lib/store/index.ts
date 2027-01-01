"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  COLLECTIONS,
  type CollectionName,
  type EntityCollections,
  type ID,
  type ISODate,
  type Settings,
  type Task,
  type TaskState,
  type WidgetId,
  type TradeResult,
  type SessionLogEntry,
} from "@/types/domain";
import { browserTimezone, dayKey } from "@/lib/time";
import { entryOf } from "@/lib/sessions/log";
import { counterPatch, countOn, isCounter, isDoneOn, isRecurring, isWeekly, targetOf, weekCheckDay, withCompletion } from "./task-logic";
import { DEFAULT_PET, normalizePet } from "@/lib/pet/life";
import { DEFAULT_WATER, normalizeWater, patchWater } from "@/lib/gym/water";
import { DEFAULT_APPEARANCE, DEFAULT_MONTHLY, DEFAULT_TRADING, normalizeAppearance, normalizeHex, normalizeMonthly, normalizePinned, normalizeTheme, normalizeTrading } from "@/lib/appearance";
import { DEFAULT_STATION, normalizeStation } from "@/lib/station/model";
import { defaultWidgetStudio, normalizeWidgetStudio } from "@/lib/widgets/config";

export function uid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  // RFC4122 v4 fallback (non-secure contexts, e.g. LAN http on mobile)
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const nowISO = () => new Date().toISOString();

export const DEFAULT_WIDGETS: WidgetId[] = [
  "pet",
  "next-session",
  "tasks",
  "activity",
  "goals",
  "rule",
  "session-clocks",
  "habits",
  "notes",
  "reminders",
  "companion",
];

/** Clean dashboard: only these show by default; the rest live in their own pages and can be re-enabled. */
export const DEFAULT_VISIBLE_WIDGETS: WidgetId[] = ["pet", "next-session", "tasks", "activity"];
export const defaultWidgetLayout = () => DEFAULT_WIDGETS.map((id) => ({ id, visible: DEFAULT_VISIBLE_WIDGETS.includes(id) }));

export const defaultSettings = (): Settings => ({
  displayName: "",
  timezone: typeof window === "undefined" ? "UTC" : browserTimezone(),
  theme: "carbon",
  accent: "blue",
  notifications: false,
  widgets: defaultWidgetLayout(),
  focusMinutes: 25,
  weekStartsOn: 1,
  reduceMotion: false,
  tourDone: false,
  widgetStudio: defaultWidgetStudio(),
  bookReader: { zoom: 1, fontScale: 100, theme: "dark" },
  monthly: DEFAULT_MONTHLY,
  trading: DEFAULT_TRADING,
  water: DEFAULT_WATER,
  pet: DEFAULT_PET,
  station: DEFAULT_STATION,
  showTrading: true,
  pinned: null,
  socialBg: null,
  seenUpdate: "",
  appearance: DEFAULT_APPEARANCE,
  updatedAt: new Date(0).toISOString(),
});

type Tables = { [K in CollectionName]: Record<ID, EntityCollections[K]> };
type Pending = { [K in CollectionName]: ID[] };

type NewEntity<K extends CollectionName> = Omit<EntityCollections[K], "id" | "createdAt" | "updatedAt" | "deletedAt"> & {
  id?: ID;
};

export interface AppState extends Tables {
  settings: Settings;
  pending: Pending;
  settingsPending: boolean;
  /** device-local: has the user chosen local mode or signed in */
  onboarded: boolean;
  /** device-local: desktop sidebar collapsed */
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;

  create: <K extends CollectionName>(col: K, data: NewEntity<K>) => EntityCollections[K];
  update: <K extends CollectionName>(col: K, id: ID, patch: Partial<EntityCollections[K]>) => void;
  remove: <K extends CollectionName>(col: K, id: ID) => void;
  restore: <K extends CollectionName>(col: K, id: ID) => void;
  setSettings: (patch: Partial<Settings>) => void;
  setOnboarded: (v: boolean) => void;

  /** sync-engine hooks */
  applyRemote: <K extends CollectionName>(col: K, rows: EntityCollections[K][]) => void;
  applyRemoteSettings: (s: Partial<Settings>) => void;
  clearPending: (col: CollectionName, ids: ID[]) => void;
  clearSettingsPending: () => void;
  markAllPending: () => void;
  /** Puts back local changes that never reached the cloud (newer copy wins) and queues them for upload. */
  restoreUnsynced: <K extends CollectionName>(col: K, rows: EntityCollections[K][]) => void;
  resetAll: () => void;

  /** domain helpers */
  toggleTask: (id: ID, day: ISODate) => void;
  /** Creates again, as tasks of this month, the recurring tasks given. What they already have done this month moves with them. */
  repeatRoutines: (ids: ID[]) => void;
  /** Counter tasks: adds `delta` (+1 / -1) to the count of `day`; reaching the target completes the task. */
  stepTask: (id: ID, day: ISODate, delta: number) => void;
  /** En progreso / Hecho / Suspendido. "done" completes the task (for `day` if it is recurring). */
  setTaskState: (id: ID, day: ISODate, state: TaskState) => void;
  /** Marks or unmarks a calendar day as traded. */
  toggleTradedDay: (day: ISODate) => void;
  /** Marks the day as traded and saves how it ended. */
  setTradeResult: (day: ISODate, result: TradeResult) => void;
  /** Adds (or takes away) pages read on a day; they feed the mascot. */
  addPages: (day: ISODate, pages: number) => void;
  /** Adds water to a day or changes its temperature or the base goal. */
  patchWater: (day: ISODate, patch: Parameters<typeof patchWater>[2]) => void;
  /** marks a session of a market day as done and how it felt */
  logSession: (sessionId: ID, day: ISODate, patch: Partial<SessionLogEntry>) => void;
  toggleSessionItem: (sessionId: ID, itemId: ID, day: ISODate) => void;
}

const emptyTables = (): Tables => ({
  tasks: {},
  rules: {},
  notes: {},
  sessions: {},
  reminders: {},
  goals: {},
  recaps: {},
  creators: {},
  videoStates: {},
  videoNotes: {},
  videoMessages: {},
  musicFavorites: {},
  musicPlaylists: {},
  musicHistory: {},
  gymWorkouts: {},
  gymGoals: {},
  gymProfiles: {},
  books: {},
  bookMarks: {},
  bookNotes: {},
  stationFolders: {},
  stationBoards: {},
});
const emptyPending = (): Pending => ({
  tasks: [],
  rules: [],
  notes: [],
  sessions: [],
  reminders: [],
  goals: [],
  recaps: [],
  creators: [],
  videoStates: [],
  videoNotes: [],
  videoMessages: [],
  musicFavorites: [],
  musicPlaylists: [],
  musicHistory: [],
  gymWorkouts: [],
  gymGoals: [],
  gymProfiles: [],
  books: [],
  bookMarks: [],
  bookNotes: [],
  stationFolders: [],
  stationBoards: [],
});

const addPending = (p: Pending, col: CollectionName, id: ID): Pending =>
  p[col].includes(id) ? p : { ...p, [col]: [...p[col], id] };

/** Week start and the day to record: a weekly habit checked from a later day of this week counts today. */
function checkContext(settings: Settings, task: Task, on: ISODate) {
  const ws = settings.weekStartsOn;
  const day = isRecurring(task) && isWeekly(task) ? weekCheckDay(task, on, dayKey(new Date(), settings.timezone), ws) : on;
  return { ws, day };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...emptyTables(),
      settings: defaultSettings(),
      pending: emptyPending(),
      settingsPending: false,
      onboarded: false,
      sidebarCollapsed: false,
      setSidebarCollapsed: (v) => set({ sidebarCollapsed: v }),

      create: (col, data) => {
        const t = nowISO();
        const entity = {
          ...data,
          id: data.id ?? uid(),
          createdAt: t,
          updatedAt: t,
          deletedAt: null,
        } as unknown as EntityCollections[typeof col];
        set((s) => ({
          [col]: { ...s[col], [entity.id]: entity },
          pending: addPending(s.pending, col, entity.id),
        }) as Partial<AppState>);
        return entity;
      },

      update: (col, id, patch) => {
        const cur = get()[col][id];
        if (!cur) return;
        set((s) => ({
          [col]: { ...s[col], [id]: { ...cur, ...patch, updatedAt: nowISO() } },
          pending: addPending(s.pending, col, id),
        }) as Partial<AppState>);
      },

      remove: (col, id) => get().update(col, id, { deletedAt: nowISO() } as never),
      restore: (col, id) => get().update(col, id, { deletedAt: null } as never),

      setSettings: (patch) =>
        set((s) => ({
          settings: {
            ...s.settings,
            ...patch,
            ...(patch.appearance ? { appearance: normalizeAppearance(patch.appearance) } : {}),
            ...(patch.pet ? { pet: normalizePet(patch.pet) } : {}),
            ...(patch.pinned ? { pinned: normalizePinned(patch.pinned) } : {}),
            ...(patch.station ? { station: normalizeStation(patch.station) } : {}),
            ...(patch.water ? { water: normalizeWater(patch.water) } : {}),
            ...(patch.trading ? { trading: normalizeTrading(patch.trading) } : {}),
            ...(patch.widgetStudio ? { widgetStudio: normalizeWidgetStudio(patch.widgetStudio) } : {}),
            updatedAt: nowISO(),
          },
          settingsPending: true,
        })),
      setOnboarded: (v) => set({ onboarded: v }),

      applyRemote: (col, rows) =>
        set((s) => {
          const table = { ...s[col] } as Record<ID, EntityCollections[typeof col]>;
          let changed = false;
          for (const row of rows) {
            const local = table[row.id];
            if (!local || new Date(row.updatedAt) > new Date(local.updatedAt)) {
              table[row.id] = row;
              changed = true;
            }
          }
          return changed ? ({ [col]: table } as Partial<AppState>) : {};
        }),

      applyRemoteSettings: (remote) =>
        set((s) => {
          if (!remote.updatedAt || new Date(remote.updatedAt) <= new Date(s.settings.updatedAt)) return {};
          const next = { ...s.settings, ...remote };
          return {
            settings: {
              ...next,
              theme: normalizeTheme(next.theme),
              widgetStudio: normalizeWidgetStudio(next.widgetStudio),
              monthly: normalizeMonthly(next.monthly),
              trading: normalizeTrading(next.trading),
              water: normalizeWater(next.water),
              pet: normalizePet(next.pet),
              station: normalizeStation(next.station),
              showTrading: next.showTrading !== false,
              pinned: normalizePinned(next.pinned),
              socialBg: normalizeHex(next.socialBg),
              appearance: normalizeAppearance(next.appearance),
            },
          };
        }),

      clearPending: (col, ids) =>
        set((s) => ({ pending: { ...s.pending, [col]: s.pending[col].filter((x) => !ids.includes(x)) } })),
      clearSettingsPending: () => set({ settingsPending: false }),
      markAllPending: () =>
        set((s) => {
          const p = emptyPending();
          for (const c of COLLECTIONS) p[c] = Object.keys(s[c]);
          return { pending: p, settingsPending: true };
        }),
      restoreUnsynced: (col, rows) =>
        set((s) => {
          const table = { ...s[col] } as Record<ID, EntityCollections[typeof col]>;
          let pending = s.pending;
          for (const row of rows) {
            const local = table[row.id];
            if (!local || new Date(row.updatedAt) >= new Date(local.updatedAt)) {
              table[row.id] = row;
              pending = addPending(pending, col, row.id);
            }
          }
          return { [col]: table, pending } as Partial<AppState>;
        }),
      resetAll: () =>
        set({ ...emptyTables(), settings: defaultSettings(), pending: emptyPending(), settingsPending: false, onboarded: false }),

      toggleTask: (id, on) => {
        const task = get().tasks[id];
        if (!task) return;
        const { ws, day } = checkContext(get().settings, task, on);
        const done = isDoneOn(task, day, ws);
        if (isCounter(task)) {
          // checking a counter task fills it; unchecking leaves it one step short
          get().update("tasks", id, counterPatch(task, day, done ? targetOf(task) - 1 : targetOf(task), nowISO(), ws));
        } else if (isRecurring(task)) {
          get().update("tasks", id, { completions: withCompletion(task, day, !done, ws) });
        } else {
          get().update("tasks", id, { completedAt: done ? null : nowISO() });
        }
      },

      repeatRoutines: (ids) => {
        const month = dayKey(new Date(), get().settings.timezone).slice(0, 7);
        const split = (t: Task, mine: boolean) => ({
          completions: t.completions.filter((d) => d.startsWith(month) === mine),
          progress: Object.fromEntries(Object.entries(t.progress ?? {}).filter(([d]) => d.startsWith(month) === mine)),
        });
        for (const id of ids) {
          const t = get().tasks[id];
          if (!t || t.deletedAt) continue;
          const { title, priority, category, scope, recurrence, target, notes } = t;
          get().create("tasks", { title, priority, category, scope, recurrence, target, notes, dueDate: null, completedAt: null, status: "active", ...split(t, true) });
          if (t.completions.some((d) => d.startsWith(month)) || Object.keys(t.progress ?? {}).some((d) => d.startsWith(month))) get().update("tasks", id, split(t, false));
        }
      },

      setTaskState: (id, on, state) => {
        const task = get().tasks[id];
        if (!task) return;
        const { ws, day } = checkContext(get().settings, task, on);
        const done = isDoneOn(task, day, ws);
        const patch: Partial<Task> = { status: state === "suspended" ? "suspended" : "active" };
        if ((state === "done" && !done) || (state === "progress" && done)) {
          const next = state === "done";
          if (isCounter(task)) Object.assign(patch, counterPatch(task, day, next ? targetOf(task) : targetOf(task) - 1, nowISO(), ws));
          else if (isRecurring(task)) patch.completions = withCompletion(task, day, next, ws);
          else patch.completedAt = next ? nowISO() : null;
        }
        get().update("tasks", id, patch);
      },

      stepTask: (id, on, delta) => {
        const task = get().tasks[id];
        if (!task || !isCounter(task) || task.status === "suspended") return;
        const { ws, day } = checkContext(get().settings, task, on);
        get().update("tasks", id, counterPatch(task, day, countOn(task, day, ws) + delta, nowISO(), ws));
      },

      addPages: (day, n) => {
        const { pet } = get().settings;
        const pages = { ...pet.pages, [day]: Math.max(0, (pet.pages[day] ?? 0) + n) };
        get().setSettings({ pet: { ...pet, pages } });
      },
      patchWater: (day, patch) => get().setSettings({ water: patchWater(get().settings.water, day, patch) }),

      toggleTradedDay: (day) => {
        const { trading } = get().settings;
        const days = trading.days.includes(day) ? trading.days.filter((d) => d !== day) : [...trading.days, day];
        get().setSettings({ trading: { ...trading, days } });
      },

      setTradeResult: (day, result) => {
        const { trading } = get().settings;
        get().setSettings({ trading: { ...trading, days: [...trading.days, day], results: { ...trading.results, [day]: result } } });
      },

      logSession: (sessionId, day, patch) => {
        const s = get().sessions[sessionId];
        if (!s) return;
        get().update("sessions", sessionId, { log: { ...s.log, [day]: { ...entryOf(s, day), ...patch } } });
      },

      toggleSessionItem: (sessionId, itemId, day) => {
        const s = get().sessions[sessionId];
        if (!s) return;
        const done = s.checklistDone[day] ?? [];
        const next = done.includes(itemId) ? done.filter((x) => x !== itemId) : [...done, itemId];
        get().update("sessions", sessionId, { checklistDone: { ...s.checklistDone, [day]: next } });
      },
    }),
    {
      name: "trading-companion",
      version: 2,
      storage: createJSONStorage(() => localStorage),
      /**
       * v2 (redesign): blue Liquid Glass accent replaces the old emerald default,
       * dashboard starts clean (other widgets stay available, hidden), and the
       * welcome tour is offered once. Marked pending so it wins over older cloud copies.
       */
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        if (version < 2 && p.settings) {
          p.settings = {
            ...p.settings,
            accent: p.settings.accent === "emerald" ? "blue" : p.settings.accent,
            widgets: defaultWidgetLayout(),
            tourDone: false,
            updatedAt: nowISO(),
          };
          p.settingsPending = true;
        }
        return p as AppState;
      },
      skipHydration: true,
      partialize: (s) => {
        const { create: _c, update: _u, remove: _r, ...rest } = s;
        void _c;
        void _u;
        void _r;
        return rest;
      },
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        const settings = { ...defaultSettings(), ...(p.settings ?? {}) };
        // keep widget list in sync with known widgets
        const known = new Set(DEFAULT_WIDGETS);
        const existing = settings.widgets.filter((w) => known.has(w.id));
        for (const id of DEFAULT_WIDGETS) if (!existing.find((w) => w.id === id)) existing.splice(DEFAULT_WIDGETS.indexOf(id), 0, { id, visible: DEFAULT_VISIBLE_WIDGETS.includes(id) });
        settings.widgets = existing;
        settings.widgetStudio = normalizeWidgetStudio(settings.widgetStudio);
        settings.monthly = normalizeMonthly(settings.monthly);
        settings.trading = normalizeTrading(settings.trading);
        settings.water = normalizeWater(settings.water);
        settings.pet = normalizePet(settings.pet);
        settings.station = normalizeStation(settings.station);
        settings.showTrading = settings.showTrading !== false;
        settings.pinned = normalizePinned(settings.pinned);
        settings.socialBg = normalizeHex(settings.socialBg);
        settings.appearance = normalizeAppearance(settings.appearance);
        settings.theme = normalizeTheme(settings.theme);
        return { ...current, ...p, settings, pending: { ...emptyPending(), ...(p.pending ?? {}) } };
      },
    },
  ),
);

/* ------------------------------- selectors -------------------------------- */

export function alive<T extends { deletedAt: string | null }>(rec: Record<string, T>): T[] {
  return Object.values(rec).filter((x) => !x.deletedAt);
}
