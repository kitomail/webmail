"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail: whether the window is phone-narrow (below 768px). The window's
 * width, not a Pro pane's: sheets, the floating selection bar and the
 * drawer swipe belong to the phone itself. False on the server and where
 * matchMedia is missing.
 */
export const KITO_PHONE_QUERY = "(max-width: 767px)";

function phoneList(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(KITO_PHONE_QUERY) : null;
}

function subscribe(onChange: () => void): () => void {
  const list = phoneList();
  if (!list) return () => {};
  list.addEventListener?.("change", onChange);
  return () => list.removeEventListener?.("change", onChange);
}

export function isKitoPhone(): boolean {
  return phoneList()?.matches ?? false;
}

export function useKitoPhone(): boolean {
  return useSyncExternalStore(subscribe, isKitoPhone, () => false);
}
