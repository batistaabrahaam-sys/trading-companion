"use client";

import { create } from "zustand";

/** Unread counters shown on the navigation (filled by the Social Hub realtime listener). */
export const useSocialBadges = create<{
  notifications: number;
  messages: number;
  set: (p: Partial<{ notifications: number; messages: number }>) => void;
}>((set) => ({
  notifications: 0,
  messages: 0,
  set: (p) => set(p),
}));
