"use client";

import { useSyncExternalStore } from "react";
import { useKitoQuer } from "@/hooks/use-kito-quer";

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

/** kitomail: how long a sheet takes to slide down before it is gone (kitomail.css, variant A). */
export const KITO_SHEET_CLOSE_MS = 250;

/** The wait before a closing sheet goes; none when the system asks for less motion. */
export function kitoSheetCloseMs(): number {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return 0;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : KITO_SHEET_CLOSE_MS;
}

export function useKitoPhone(): boolean {
  const narrow = useSyncExternalStore(subscribe, isKitoPhone, () => false);
  // r5x: a preview of Files on its side keeps the phone's view (hooks/use-kito-quer.ts).
  const quer = useKitoQuer();
  return narrow || quer;
}
