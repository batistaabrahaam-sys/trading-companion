"use client";

import { useEffect } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { useAppStore } from "@/lib/store";
import { COLLECTIONS, type CollectionName, type Settings } from "@/types/domain";
import { useSyncStatus } from "./status";
import { fromRow, tableOf, toRow } from "./mapping";

const OWNER_KEY = "tc-owner";

/**
 * Tables added by later migrations (e.g. 0002 ICT Knowledge) may not exist yet in
 * a project that only ran 0001. Skip them instead of breaking the whole sync;
 * their changes stay pending and upload once the migration runs.
 */
const missing = new Set<CollectionName>();
const isMissingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|could not find the table/i.test(e.message ?? ""));
const pullKey = (uid: string) => `tc-last-pull:${uid}`;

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

async function upsertRows(sb: SupabaseClient, table: string, rows: Record<string, unknown>[]) {
  let last: { code?: string; message?: string } | null = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const { error } = await sb.from(table).upsert(rows.map((r) => withoutDropped(table, r)));
    last = error;
    const col = missingColumn(error);
    if (!col || droppedColumns.get(table)?.has(col)) return error;
    droppedColumns.set(table, new Set([...(droppedColumns.get(table) ?? []), col]));
  }
  return last;
}

async function pull(sb: SupabaseClient, userId: string) {
  const since = localStorage.getItem(pullKey(userId)) ?? "1970-01-01T00:00:00Z";
  const started = new Date().toISOString();
  const store = useAppStore.getState();
  for (const col of COLLECTIONS) {
    const { data, error } = await sb.from(tableOf(col)).select("*").gt("updated_at", since).limit(5000);
    if (isMissingTable(error)) {
      missing.add(col);
      continue;
    }
    missing.delete(col);
    if (error) throw error;
    if (data?.length) store.applyRemote(col, data.map((r) => fromRow(r)) as never);
  }
  const { data: profile, error } = await sb.from("profiles").select("settings, updated_at").eq("id", userId).maybeSingle();
  if (error) throw error;
  if (profile?.settings) store.applyRemoteSettings({ ...(profile.settings as Partial<Settings>), updatedAt: profile.updated_at });
  localStorage.setItem(pullKey(userId), started);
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
  if (s.settingsPending) {
    const { updatedAt, ...settings } = s.settings;
    const { error } = await sb.from("profiles").upsert({ id: userId, settings, updated_at: updatedAt });
    if (error) throw error;
    if (useAppStore.getState().settings.updatedAt === updatedAt) s.clearSettingsPending();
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
    let timer: ReturnType<typeof setTimeout> | null = null;
    let running = false;
    let again = false;
    let cancelled = false;

    const run = async () => {
      if (!userId || cancelled) return;
      if (!navigator.onLine) return status.set({ state: "offline" });
      if (running) {
        again = true;
        return;
      }
      running = true;
      status.set({ state: "syncing", error: null });
      try {
        await push(sb, userId);
        await pull(sb, userId);
        status.set({ state: "idle", lastSyncedAt: new Date().toISOString() });
      } catch (e) {
        status.set({ state: "error", error: e instanceof Error ? e.message : String(e) });
        timer = setTimeout(run, 15_000);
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

    const start = async () => {
      const { data } = await sb.auth.getUser();
      const user = data.user;
      if (!user || cancelled) {
        status.set({ mode: "local", state: "idle" });
        return;
      }
      userId = user.id;
      status.set({ mode: "cloud", email: user.email ?? null });
      const owner = localStorage.getItem(OWNER_KEY);
      const store = useAppStore.getState();
      if (owner && owner !== user.id) {
        // different account on this device: never mix data
        store.resetAll();
        localStorage.removeItem(pullKey(user.id));
      } else if (!owner) {
        // first sign-in on this device: upload local-mode data
        store.markAllPending();
      }
      localStorage.setItem(OWNER_KEY, user.id);
      store.setOnboarded(true);
      await run();

      channel = sb.channel(`user-${user.id}`);
      for (const col of COLLECTIONS) {
        if (missing.has(col)) continue;
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table: tableOf(col), filter: `user_id=eq.${user.id}` },
          (payload) => {
            const row = payload.new as Record<string, unknown> | undefined;
            if (row && "id" in row) useAppStore.getState().applyRemote(col as CollectionName, [fromRow(row)] as never);
          },
        );
      }
      channel.subscribe();
    };
    void start();

    const unsub = useAppStore.subscribe((s, prev) => {
      if (s.pending !== prev.pending || s.settingsPending !== prev.settingsPending) {
        const any = COLLECTIONS.some((c) => s.pending[c].length) || s.settingsPending;
        if (any) schedule();
      }
    });
    const onOnline = () => void run();
    const onOffline = () => status.set({ state: "offline" });
    const onVisible = () => document.visibilityState === "visible" && void run();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      cancelled = true;
      unsub();
      if (timer) clearTimeout(timer);
      if (channel) void sb.removeChannel(channel);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
