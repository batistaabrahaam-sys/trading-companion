"use client";

import { create } from "zustand";
import { getSupabase } from "@/lib/supabase/client";

/**
 * Push: notices sent by the server (supabase/functions/push), so they arrive with the app closed. Each device
 * subscribes on its own.
 */
export type PushStatus =
  | "unknown"
  /** iPhone or iPad in Safari: only the installed app can receive notices */
  | "install"
  | "unsupported"
  | "denied"
  | "off"
  | "on"
  | "error";
export const usePush = create<{ status: PushStatus }>(() => ({ status: "unknown" }));
const set = (status: PushStatus) => usePush.setState({ status });

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const installed = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const capable = () => "serviceWorker" in navigator && "PushManager" in window && typeof Notification !== "undefined";

const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const toText = (b: ArrayBuffer | null) => (b ? btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") : "");

/** What this device can do, without asking the user anything. */
export function checkPush(): PushStatus {
  const status = !capable() ? (isApple() && !installed() ? "install" : "unsupported") : Notification.permission === "denied" ? "denied" : usePush.getState().status === "on" ? "on" : "off";
  set(status);
  return status;
}

/** Subscribes this device. The permission must already be granted. Safe to repeat. */
export async function enablePush(): Promise<PushStatus> {
  const sb = getSupabase();
  if (!sb || checkPush() === "install" || !capable() || Notification.permission !== "granted") return usePush.getState().status;
  try {
    const reg = await navigator.serviceWorker.ready;
    const { data: key, error } = await sb.rpc("push_public_key");
    if (error || !key) throw error ?? new Error("push: no key");
    let sub = await reg.pushManager.getSubscription();
    if (sub && toText(sub.options.applicationServerKey) !== key) {
      await sub.unsubscribe();
      sub = null;
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key as string) });
    const saved = await sb.rpc("push_subscribe", { p_endpoint: sub.endpoint, p_p256dh: toText(sub.getKey("p256dh")), p_auth: toText(sub.getKey("auth")) });
    if (saved.error) throw saved.error;
    set("on");
  } catch (e) {
    console.warn("push", e);
    set("error");
  }
  return usePush.getState().status;
}

/** This device stops receiving notices (switched off, or signing out). Never throws. */
export async function disablePush() {
  try {
    if (!capable()) return;
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await getSupabase()?.rpc("push_unsubscribe", { p_endpoint: sub.endpoint });
      await sub.unsubscribe();
    }
  } catch (e) {
    console.warn("push", e);
  }
  set("unknown");
  checkPush();
}

export async function testPush() {
  const { error } = await getSupabase()!.rpc("push_test");
  if (error) throw error;
}
