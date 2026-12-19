"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail (Mizu, 15.12.2026): "Always show navigation" on the phone. When on,
 * the floating bottom bar stays unfolded. Turned on and off by the switch in
 * Settings > Appearance, or by tapping twice on the bar's ✕ / ···.
 *
 * Kept on this device only (localStorage), not in the settings store: the
 * settings store syncs across devices, and the floating bar exists only on
 * the phone.
 */
const KEY = "kito-mz-nav-pinned";
const EVENT = "kito-mz-nav-pinned-change";

export function readMizuNavPinned(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setMizuNavPinned(pinned: boolean): void {
  try {
    if (pinned) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // No storage (blocked, full): the choice can't be kept; the bar folds as usual.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useMizuNavPinned(): boolean {
  return useSyncExternalStore(subscribe, readMizuNavPinned, () => false);
}
