"use client";

import { useEffect } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { nowISO, useAppStore } from "@/lib/store";
import { COLLECTIONS, type CollectionName, type Settings } from "@/types/domain";
import { useSyncStatus } from "./status";
import { fromRow, tableOf, toRow } from "./mapping";

/** Account whose data this device holds. */
const OWNER_KEY = "tc-owner";
/** Local changes of a previous account that never reached the cloud, kept until it signs in again. */
const unsyncedKey = (uid: string) => `tc-unsynced:${uid}`;
/** Per-table pull cursors, in server time. */
const cursorKey = (uid: string) => `tc-pull-cursor:${uid}`;
/** Old device-clock cursor (before server_updated_at). */
const legacyPullKey = (uid: string) => `tc-last-pull:${uid}`;

/** Rows are re-read this far behind the cursor: covers transactions that commit out of order. */
const OVERLAP_MS = 2 * 60_000;
const PAGE = 1000;
const EPOCH = "1970-01-01T00:00:00Z";

/**
 * Tables added by later migrations (e.g. 0002 ICT Knowledge) may not exist yet in
 * a project that only ran 0001. Skip them instead of breaking the whole sync;
 * their changes stay pending and upload once the migration runs.
 */
const missing = new Set<CollectionName>();
/** Tables whose migration may still be waiting: listening to one that does not exist would close the whole realtime channel. */
const MAYBE_MISSING: CollectionName[] = ["stationFolders", "stationBoards"];
const isMissingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|could not find the table/i.test(e.message ?? ""));
/** Project without migration 0015: no server_updated_at column. */
let noServerClock = false;
const isMissingServerClock = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42703" || /server_updated_at/i.test(e.message ?? ""));

/**
 * Columns added by later migrations (e.g. 0005 tasks.status) may not exist yet.
 * PostgREST rejects the whole upsert with PGRST204; drop that column and retry,
 * so older projects keep syncing everything else.
 */
const droppedColumns = new Map<string, Set<string>>();
const missingColumn = (e: { code?: string; message?: string } | null) =>
  e && (e.code === "PGRST204" || /could not find the '.+' column/i.test(e.message ?? "")) ? (/'([^']+)' column/.exec(e.message ?? "")?.[1] ?? null) : null;
const withoutDropped = (table: string, row: Record<string, unknown>) => {
  const drop = droppedColumns.get(table);
  if (!drop?.size) return row;
  const out = { ...row };
  for (const c of drop) delete out[c];
  return out;
};

/** Supabase errors are plain objects, not Error: show their message, not "[object Object]". */
function errorText(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === "object") {
    const { message, code } = e as { message?: unknown; code?: unknown };
    if (typeof message === "string" && message) return typeof code === "string" && code ? `${message} (${code})` : message;
  }
  return String(e);
}

async function upsertRows(sb: SupabaseClient, table: string, rows: Record<string, unknown>[]) {
  let last: { code?: string; message?: string } | null = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    // missing=default: a field one row lacks (e.g. an older book with no readingLog)
    // takes the column default instead of null, which NOT NULL columns reject
    const { error } = await sb.from(table).upsert(rows.map((r) => withoutDropped(table, r)), { defaultToNull: false });
    last = error;
    const col = missingColumn(error);
    if (!col || droppedColumns.get(table)?.has(col)) return error;
    droppedColumns.set(table, new Set([...(droppedColumns.get(table) ?? []), col]));
  }
  return last;
}

function readCursors(uid: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(cursorKey(uid)) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

const back = (iso: string) => new Date(Math.max(0, new Date(iso).getTime() - OVERLAP_MS)).toISOString();

/** Rows of a table changed since `since`, oldest first, page by page. */
async function fetchChanged(sb: SupabaseClient, table: string, column: string, since: string) {
  const rows: Record<string, unknown>[] = [];
  let from = since;
  for (;;) {
    const { data, error } = await sb.from(table).select("*").gt(column, from).order(column, { ascending: true }).limit(PAGE);
    if (error) return { rows, error };
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return { rows, error: null };
    from = String(data[data.length - 1][column]);
  }
}

/**
 * Downloads what changed on the server since the last pull. The cursor is the
 * server's own clock (server_updated_at), never the device clock, so a change that
 * was made offline, or on a device whose clock is off, is not skipped.
 */
async function pull(sb: SupabaseClient, userId: string) {
  const store = useAppStore.getState();
  const cursors = readCursors(userId);
  const legacy = localStorage.getItem(legacyPullKey(userId)) ?? EPOCH;
  const legacyStarted = new Date().toISOString();
  // all tables at once: one round trip of latency instead of one per table
  const results = await Promise.all(
    COLLECTIONS.map(async (col) => {
      const table = tableOf(col);
      let result = noServerClock
        ? await fetchChanged(sb, table, "updated_at", back(legacy))
        : await fetchChanged(sb, table, "server_updated_at", back(cursors[table] ?? EPOCH));
      if (!noServerClock && isMissingServerClock(result.error)) {
        noServerClock = true;
        result = await fetchChanged(sb, table, "updated_at", back(legacy));
      }
      return { col, table, result };
    }),
  );
  let failure: unknown = null;
  for (const { col, table, result } of results) {
    if (isMissingTable(result.error)) {
      missing.add(col);
      continue;
    }
    missing.delete(col);
    if (result.error) {
      failure ??= result.error;
      continue;
    }
    if (result.rows.length) {
      store.applyRemote(col, result.rows.map((r) => fromRow(r)) as never);
      const last = result.rows[result.rows.length - 1].server_updated_at;
      if (typeof last === "string") cursors[table] = last;
    }
  }
  if (failure) {
    localStorage.setItem(cursorKey(userId), JSON.stringify(cursors));
    throw failure;
  }
  localStorage.setItem(cursorKey(userId), JSON.stringify(cursors));
  if (noServerClock) localStorage.setItem(legacyPullKey(userId), legacyStarted);
  const { data: profile, error } = await sb.from("profiles").select("settings, updated_at").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (profile?.settings) store.applyRemoteSettings({ ...(profile.settings as Partial<Settings>), updatedAt: profile.updated_at });
}

async function push(sb: SupabaseClient, userId: string) {
  const s = useAppStore.getState();
  for (const col of COLLECTIONS) {
    const ids = s.pending[col];
    if (!ids.length || missing.has(col)) continue;
    const snapshot = ids.map((id) => s[col][id]).filter(Boolean);
    const error = await upsertRows(
      sb,
      tableOf(col),
      snapshot.map((e) => toRow(e as unknown as Record<string, unknown>, userId)),
    );
    if (isMissingTable(error)) {
      missing.add(col);
      continue;
    }
    if (error) throw error;
    // only clear the ones not modified again meanwhile
    const latest = useAppStore.getState()[col];
    s.clearPending(
      col,
      snapshot.filter((e) => latest[e.id]?.updatedAt === e.updatedAt).map((e) => e.id),
    );
  }
  if (useAppStore.getState().settingsPending) {
    if (isUntouched(useAppStore.getState().settings.updatedAt)) {
      // first time with this account on this device: the settings it already has in the cloud win
      const { data: cloud, error } = await sb.from("profiles").select("settings, updated_at").eq("id", userId).maybeSingle();
      if (error) throw error;
      const saved = cloud?.settings as Partial<Settings> | undefined;
      if (isUntouched(useAppStore.getState().settings.updatedAt)) {
        if (saved && Object.keys(saved).length && !isUntouched(cloud!.updated_at)) {
          s.applyRemoteSettings({ ...saved, updatedAt: cloud!.updated_at });
          s.clearSettingsPending();
          return;
        }
        useAppStore.setState((x) => ({ settings: { ...x.settings, updatedAt: nowISO() } }));
      }
    }
    const { updatedAt, ...settings } = useAppStore.getState().settings;
    const { error } = await sb.from("profiles").upsert({ id: userId, settings, updated_at: updatedAt });
    if (error) throw error;
    if (useAppStore.getState().settings.updatedAt === updatedAt) s.clearSettingsPending();
  }
}

/** Settings that were never changed, or that must not win over the ones in the cloud. */
const isUntouched = (updatedAt: string) => new Date(updatedAt).getTime() <= 0;

/** Keeps the local changes of `owner` that never reached the cloud, before the device switches account. */
function keepUnsynced(owner: string) {
  const s = useAppStore.getState();
  const out: Partial<Record<CollectionName, unknown[]>> = {};
  let count = 0;
  for (const col of COLLECTIONS) {
    const rows = s.pending[col].map((id) => s[col][id]).filter(Boolean);
    if (rows.length) {
      out[col] = rows;
      count += rows.length;
    }
  }
  if (!count) return;
  try {
    const prev = JSON.parse(localStorage.getItem(unsyncedKey(owner)) ?? "{}") as Partial<Record<CollectionName, unknown[]>>;
    for (const col of COLLECTIONS) if (prev[col]?.length) out[col] = [...prev[col]!, ...(out[col] ?? [])];
    localStorage.setItem(unsyncedKey(owner), JSON.stringify(out));
  } catch {
    // storage full: nothing else we can do without mixing accounts
  }
}

/** Puts back the unsynced changes this account left on this device, if any. */
function restoreUnsynced(uid: string) {
  const raw = localStorage.getItem(unsyncedKey(uid));
  if (!raw) return;
  try {
    const saved = JSON.parse(raw) as Partial<Record<CollectionName, unknown[]>>;
    const store = useAppStore.getState();
    for (const col of COLLECTIONS) if (saved[col]?.length) store.restoreUnsynced(col, saved[col] as never);
  } finally {
    localStorage.removeItem(unsyncedKey(uid));
  }
}

export function SyncEngine() {
  useEffect(() => {
    const sb = getSupabase();
    const status = useSyncStatus.getState();
    if (!sb) {
      status.set({ mode: "local", state: "idle" });
      return;
    }
    let userId: string | null = null;
    let channel: RealtimeChannel | null = null;
    let lateChannel: RealtimeChannel | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let running = false;
    let again = false;
    let cancelled = false;
    let failures = 0;
    let starting: Promise<void> | null = null;

    const listen = (ch: RealtimeChannel, col: CollectionName, uid: string) =>
      ch.on("postgres_changes", { event: "*", schema: "public", table: tableOf(col), filter: `user_id=eq.${uid}` }, (payload) => {
        const row = payload.new as Record<string, unknown> | undefined;
        if (row && "id" in row) useAppStore.getState().applyRemote(col, [fromRow(row)] as never);
      });

    const run = async () => {
      if (!userId || cancelled) return;
      if (!navigator.onLine) return status.set({ state: "offline" });
      if (running) {
        again = true;
        return;
      }
      running = true;
      const uid = userId;
      status.set({ state: "syncing", error: null });
      try {
        await push(sb, uid);
        await pull(sb, uid);
        failures = 0;
        useSyncStatus.setState({ missing: [...missing] });
        const late = MAYBE_MISSING.filter((c) => !missing.has(c));
        if (late.length && !lateChannel && userId === uid && !cancelled) {
          const ch = sb.channel(`user-late-${uid}`);
          for (const col of late) listen(ch, col, uid);
          ch.subscribe();
          lateChannel = ch;
        }
        if (userId === uid) status.set({ state: "idle", lastSyncedAt: new Date().toISOString() });
      } catch (e) {
        // back off: 15 s, 30 s, 1 min... up to 5 min, so a persistent error does not hammer the API
        failures++;
        status.set({ state: "error", error: errorText(e) });
        if (timer) clearTimeout(timer);
        timer = setTimeout(run, Math.min(300_000, 15_000 * 2 ** (failures - 1)));
      } finally {
        running = false;
        if (again) {
          again = false;
          void run();
        }
      }
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, 900);
    };

    const stop = () => {
      userId = null;
      failures = 0;
      if (timer) clearTimeout(timer);
      timer = null;
      if (channel) void sb.removeChannel(channel);
      channel = null;
      if (lateChannel) void sb.removeChannel(lateChannel);
      lateChannel = null;
    };

    const start = async () => {
      const { data } = await sb.auth.getUser();
      const user = data.user;
      if (cancelled) return;
      if (!user) {
        stop();
        status.set({ mode: "local", state: "idle", email: null });
        return;
      }
      if (user.id === userId) return;
      stop();
      userId = user.id;
      status.set({ mode: "cloud", email: user.email ?? null });
      const owner = localStorage.getItem(OWNER_KEY);
      const store = useAppStore.getState();
      if (owner && owner !== user.id) {
        // different account on this device: never mix data, but keep what the
        // previous account had not uploaded yet, for when it signs in again
        keepUnsynced(owner);
        store.resetAll();
      } else if (!owner) {
        // first sign-in on this device: upload local-mode data
        store.markAllPending();
        useAppStore.setState((s) => ({ settings: { ...s.settings, updatedAt: new Date(0).toISOString() } }));
      }
      if (owner !== user.id) {
        // this device holds none of the account's data now: download all of it, not only what changed since last time
        localStorage.removeItem(cursorKey(user.id));
        localStorage.removeItem(legacyPullKey(user.id));
      }
      localStorage.setItem(OWNER_KEY, user.id);
      restoreUnsynced(user.id);
      store.setOnboarded(true);
      const ch = sb.channel(`user-${user.id}`);
      for (const col of COLLECTIONS) {
        if (missing.has(col) || MAYBE_MISSING.includes(col)) continue;
        listen(ch, col, user.id);
      }
      ch.on("postgres_changes", { event: "*", schema: "public", table: "profiles", filter: `id=eq.${user.id}` }, (payload) => {
        const row = payload.new as { settings?: Partial<Settings>; updated_at?: string } | undefined;
        if (row?.settings && row.updated_at) useAppStore.getState().applyRemoteSettings({ ...row.settings, updatedAt: row.updated_at });
      });
      // listen before the first pull; each time the channel is (re)subscribed, pull
      // again, so a change made before the listener was live is never lost
      ch.subscribe((state) => {
        if (state === "SUBSCRIBED") void run();
      });
      channel = ch;
      await run();
    };
    const restart = () => {
      starting = (starting ?? Promise.resolve()).then(start, start);
    };
    restart();

    // sign-in, sign-out or account switch without a page reload
    const { data: auth } = sb.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        stop();
        status.set({ mode: "local", state: "idle", email: null });
      } else if ((event === "SIGNED_IN" || event === "INITIAL_SESSION" || event === "USER_UPDATED") && session?.user && session.user.id !== userId) {
        restart();
      }
    });

    const unsub = useAppStore.subscribe((s, prev) => {
      if (s.pending !== prev.pending || s.settingsPending !== prev.settingsPending) {
        const any = COLLECTIONS.some((c) => s.pending[c].length) || s.settingsPending;
        if (any) schedule();
      }
    });
    const onOnline = () => {
      failures = 0;
      void run();
    };
    const onOffline = () => status.set({ state: "offline" });
    const onVisible = () => document.visibilityState === "visible" && void run();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      auth.subscription.unsubscribe();
      unsub();
      stop();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
