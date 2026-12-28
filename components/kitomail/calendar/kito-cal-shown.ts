"use client";

import { useSyncExternalStore } from "react";
import { monthKey } from "@/components/kitomail/calendar/kito-cal-months";

/**
 * kitomail (r8a, 26.12.2026): the month the list is at, for the head. It follows the finger at once;
 * Bulwark, which draws its whole page anew for it, is told when the list has come to rest.
 */
let shown: Date | null = null;
const listeners = new Set<() => void>();

export function setKitoCalShown(month: Date | null): void {
  if (shown?.getTime() === month?.getTime()) return;
  shown = month;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useKitoCalShown(): Date | null {
  return useSyncExternalStore(subscribe, () => shown, () => null);
}

/** r8c: only its month (yyyy-MM): in the agenda the day changes all the time, and the head names the month. */
export function useKitoCalShownMonth(): string | null {
  return useSyncExternalStore(subscribe, () => shown && monthKey(shown), () => null);
}

/** r8q: whether the head names this month (yyyy-MM) or year (yyyy) now. Only the two it changes between are drawn anew. */
export function useKitoCalNamed(key: string): boolean {
  return useSyncExternalStore(subscribe, () => !!shown && monthKey(shown).startsWith(key), () => false);
}

export function kitoCalShown(): Date | null {
  return shown;
}
