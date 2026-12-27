"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { useAppStore, alive } from "@/lib/store";
import { dayKey, formatTime, sessionState } from "@/lib/time";
import { reminderAppliesOn } from "@/components/dashboard/widgets/reminders";
import { useHydrated } from "@/lib/store/hooks";
import { useSyncStatus } from "@/lib/sync/status";
import { checkPush, disablePush, enablePush, usePush } from "./push";
import { advanceReminder, noteTitle } from "@/lib/notes/reminders";

const WINDOW_MS = 5 * 60_000; // never fire stale reminders older than 5 min
/** a note reminder missed while the app was closed still shows if it is this recent */
const NOTE_LATE_MS = 6 * 60 * 60_000;
const firedSessions = new Set<string>();

/** `fromServer`: the server sends this one too, so a device that receives push only needs the message inside the app. */
export async function notify(title: string, body?: string, { fromServer = false } = {}) {
  toast(title, { description: body });
  if (fromServer && usePush.getState().status === "on") return;
  const { notifications } = useAppStore.getState().settings;
  if (!notifications || typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", tag: title });
    else new Notification(title, { body, icon: "/icons/icon-192.png" });
  } catch {
    /* notification API unavailable */
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

function tick() {
  const s = useAppStore.getState();
  const tz = s.settings.timezone;
  const now = new Date();
  const today = dayKey(now, tz);
  const hm = formatTime(now, tz);

  for (const r of alive(s.reminders)) {
    if (!reminderAppliesOn(r, today) || r.lastFiredOn === today || r.time > hm) continue;
    // minutes since scheduled time today
    const [h, m] = r.time.split(":").map(Number);
    const [nh, nm] = hm.split(":").map(Number);
    const late = (nh * 60 + nm - (h * 60 + m)) * 60_000;
    s.update("reminders", r.id, { lastFiredOn: today, ...(r.repeat === "once" ? { enabled: false } : {}) });
    if (late <= WINDOW_MS) void notify(r.title, `Recordatorio · ${r.time}`, { fromServer: true });
  }

  for (const n of alive(s.notes)) {
    const r = n.reminder;
    if (!r) continue;
    const at = new Date(r.at).getTime();
    if (!(at <= now.getTime())) continue;
    s.update("notes", n.id, { reminder: advanceReminder(r, now) });
    if (now.getTime() - at <= NOTE_LATE_MS) void notify(`Nota: ${noteTitle(n.content)}`, "Recordatorio de tus notas", { fromServer: true });
  }

  for (const sess of s.settings.showTrading ? alive(s.sessions) : []) {
    if (!sess.enabled || sess.reminderMinutes == null) continue;
    const st = sessionState(sess, now);
    if (st.kind !== "upcoming") continue;
    const lead = sess.reminderMinutes * 60_000;
    const key = `${sess.id}:${st.occurrence.start.toISOString()}`;
    if (st.msUntil <= lead && st.msUntil > lead - WINDOW_MS && !firedSessions.has(key)) {
      firedSessions.add(key);
      void notify(`${sess.name} abre en ${sess.reminderMinutes} min`, `Inicio ${formatTime(st.occurrence.start, tz)} · revisa tu checklist`, { fromServer: true });
    }
  }
}

/** Keeps this device subscribed to the server's notices while the user has them on. */
export function PushEngine() {
  const hydrated = useHydrated();
  const on = useAppStore((s) => s.settings.notifications);
  const mode = useSyncStatus((s) => s.mode);
  const email = useSyncStatus((s) => s.email);
  useEffect(() => {
    if (!hydrated) return;
    checkPush();
    if (mode !== "cloud" || !email) return;
    if (on) void enablePush();
    else void disablePush();
  }, [hydrated, on, mode, email]);
  return null;
}

export function ReminderEngine() {
  useEffect(() => {
    const first = setTimeout(tick, 1500);
    const id = setInterval(tick, 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  return null;
}
