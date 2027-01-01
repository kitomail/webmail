"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail (Mizu, r6m, 20.12.2026): "Always show search bar" on the phone. When on,
 * the head pill (the search bar at the top of Mail, Contacts, Files and the settings
 * list) never slides away while a list scrolls; where it stands and how it looks stay
 * as they are. Turned on and off by the switch in Settings > Appearance.
 * It holds the pill alone (r7g, 22.12.2026): the bars at the bottom still make room;
 * they have a switch of their own (use-mizu-nav-pinned.ts).
 *
 * Kept on this device only (localStorage), like "Always show navigation": the
 * settings store syncs across devices, and the pill exists only on the phone.
 */
const KEY = "kito-mz-head-pinned";
export const MIZU_HEAD_PINNED_EVENT = "kito-mz-head-pinned-change";

export function readMizuHeadPinned(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setMizuHeadPinned(pinned: boolean): void {
  try {
    if (pinned) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // No storage (blocked, full): the choice can't be kept; the pill moves as usual.
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(MIZU_HEAD_PINNED_EVENT));
}

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(MIZU_HEAD_PINNED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(MIZU_HEAD_PINNED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useMizuHeadPinned(): boolean {
  return useSyncExternalStore(subscribe, readMizuHeadPinned, () => false);
}
