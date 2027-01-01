"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail (r8a, 26.12.2026): the place under the head's row that a view may fill (the small month
 * of "Month: list"). The head draws it, so what is in it goes and comes back with the head.
 */
let slot: HTMLElement | null = null;
const listeners = new Set<() => void>();

/** The head's ref. */
export function setKitoCalSlot(element: HTMLElement | null): void {
  if (slot === element) return;
  slot = element;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useKitoCalSlot(): HTMLElement | null {
  return useSyncExternalStore(subscribe, () => slot, () => null);
}
