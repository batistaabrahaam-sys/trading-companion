"use client";

import { useEffect, useMemo, useRef } from "react";
import { useAppStore } from "@/lib/store";
import { useCollection, useToday } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { computeStats } from "@/lib/gym/progress";
import { bumpRanking, loadMember, submitEntries, useRanking } from "./api";
import { entriesFor } from "./compute";

/** Keeps the figures of people who joined up to date. Sends nothing for anyone else. */
export function RankingEngine() {
  const mode = useSyncStatus((s) => s.mode);
  const email = useSyncStatus((s) => s.email);
  // a new device must download the data first, or it would send zeros
  const synced = useSyncStatus((s) => !!s.lastSyncedAt);
  const member = useRanking((s) => s.member);

  useEffect(() => {
    useRanking.setState({ member: undefined });
    if (mode === "cloud") loadMember().catch(() => {}); // offline, or a project without migration 0019
  }, [mode, email]);

  return mode === "cloud" && synced && member ? <Sender key={email} gym={member.gym} trading={member.trading} /> : null;
}

function Sender({ gym, trading }: { gym: boolean; trading: boolean }) {
  const today = useToday();
  const workouts = useCollection("gymWorkouts");
  const goals = useCollection("gymGoals");
  const log = useAppStore((s) => s.settings.trading);
  const weekStartsOn = useAppStore((s) => s.settings.weekStartsOn);
  const tz = useAppStore((s) => s.settings.timezone);
  const sent = useRef("");

  const body = useMemo(() => {
    if (!today) return null;
    const stats = gym ? computeStats(workouts, goals, today, weekStartsOn, tz) : null;
    return entriesFor({ workouts, level: stats && { level: stats.level.level, xp: stats.xp }, trading: trading ? log : null, today });
  }, [today, workouts, goals, log, weekStartsOn, tz, gym, trading]);

  useEffect(() => {
    if (!body) return;
    const key = JSON.stringify(body);
    if (key === sent.current) return;
    const id = setTimeout(() => {
      submitEntries(body)
        .then(() => {
          sent.current = key;
          bumpRanking();
        })
        .catch(() => {}); // sent again with the next change or visit
    }, 1500);
    return () => clearTimeout(id);
  }, [body]);
  return null;
}
