"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail (Mizu, 15.12.2026; r7c, 22.12.2026): "Always show navigation" on the
 * phone. When on, the bars at the bottom stay in place while a list, a message or
 * a letter scrolls. Turned on and off by the switch in Settings > Appearance.
 * (Up to r7b it kept the then folding bar unfolded; the stored choice is the same.)
 *
 * Kept on this device only (localStorage), not in the settings store: the
 * settings store syncs across devices, and the floating bar exists only on
 * the phone.
 */
const KEY = "kito-mz-nav-pinned";
export const MIZU_NAV_PINNED_EVENT = "kito-mz-nav-pinned-change";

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
    // No storage (blocked, full): the choice can't be kept; the bars go and come as usual.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(MIZU_NAV_PINNED_EVENT));
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(MIZU_NAV_PINNED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MIZU_NAV_PINNED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useMizuNavPinned(): boolean {
  return useSyncExternalStore(subscribe, readMizuNavPinned, () => false);
}
