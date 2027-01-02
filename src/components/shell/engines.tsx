"use client";

import { PushEngine, ReminderEngine } from "@/lib/notifications/engine";
import { RankingEngine } from "@/lib/ranking/engine";
import { ViewportKeeper } from "@/components/shell/viewport-keeper";
import { SyncEngine } from "@/lib/sync/engine";

export function BackgroundEngines() {
  return (
    <>
      <ReminderEngine />
      <PushEngine />
      <SyncEngine />
      <ViewportKeeper />
      <RankingEngine />
    </>
  );
}
