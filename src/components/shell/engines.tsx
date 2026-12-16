"use client";

import { ReminderEngine } from "@/lib/notifications/engine";
import { SyncEngine } from "@/lib/sync/engine";

export function BackgroundEngines() {
  return (
    <>
      <ReminderEngine />
      <SyncEngine />
    </>
  );
}
