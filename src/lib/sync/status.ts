"use client";

import { create } from "zustand";

export type SyncState = "idle" | "syncing" | "error" | "offline";

interface SyncStatus {
  mode: "local" | "cloud";
  state: SyncState;
  email: string | null;
  lastSyncedAt: string | null;
  error: string | null;
  set: (p: Partial<Omit<SyncStatus, "set">>) => void;
}

export const useSyncStatus = create<SyncStatus>((set) => ({
  mode: "local",
  state: "idle",
  email: null,
  lastSyncedAt: null,
  error: null,
  set: (p) => set(p),
}));
