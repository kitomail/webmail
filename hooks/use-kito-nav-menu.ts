"use client";

import { useLayoutEffect, useSyncExternalStore, type RefObject } from "react";

/**
 * kitomail (Mizu, r7d, 22.12.2026, phone): the ⋮ of the page at hand stands at the end of the
 * floating navigation instead of in the pill at the top. The navigation offers a place for it
 * (navigation-rail.tsx), the page's header puts its button there (phone-header-actions.tsx).
 * With no such place on screen (Shimo, the desktop, a wider screen) the button stays in the
 * header, as Bulwark has it.
 */
let places: HTMLElement[] = [];
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** Offers `ref`'s element as the place for the page's ⋮, for as long as `on` holds. */
export function useOfferKitoNavMenu(ref: RefObject<HTMLElement | null>, on: boolean): void {
  useLayoutEffect(() => {
    const place = on ? ref.current : null;
    if (!place) return;
    // Another page's navigation may still be leaving: the newest one counts.
    places = [...places, place];
    tell();
    return () => {
      places = places.filter((other) => other !== place);
      tell();
    };
  }, [ref, on]);
}

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
}

/** The place in the navigation for the page's ⋮, or null: then it stays in the header. */
export function useKitoNavMenuPlace(): HTMLElement | null {
  return useSyncExternalStore(subscribe, () => places[places.length - 1] ?? null, () => null);
}
