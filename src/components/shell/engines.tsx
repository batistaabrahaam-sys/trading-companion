"use client";

import { PushEngine, ReminderEngine } from "@/lib/notifications/engine";
import { RankingEngine } from "@/lib/ranking/engine";
import { SyncEngine } from "@/lib/sync/engine";

export function BackgroundEngines() {
  return (
    <>
      <ReminderEngine />
      <PushEngine />
      <SyncEngine />
      <RankingEngine />
    </>
  );
}
