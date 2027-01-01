"use client";

import { useEffect, useLayoutEffect, useState, type RefObject } from "react";

/**
 * kitomail (Mizu, r7d, 22.12.2026, phone): the ⋮ of the page at hand stands at the end of the
 * floating navigation instead of in the pill at the top. The navigation offers a place for it
 * (navigation-rail.tsx), the page's header puts its button there (phone-header-actions.tsx).
 * With no such place on screen (Shimo, the desktop, a wider screen) the button stays in the
 * header, as Bulwark has it.
 */
let places: HTMLElement[] = [];
/** A navigation has offered its place since the page was loaded. */
let offered = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** Offers `ref`'s element as the place for the page's ⋮, for as long as `on` holds. */
export function useOfferKitoNavMenu(ref: RefObject<HTMLElement | null>, on: boolean): void {
  useLayoutEffect(() => {
    const place = on ? ref.current : null;
    if (!place) return;
    // Another page's navigation may still be leaving: the newest one counts.
    places = [...places, place];
    offered = true;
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

const newest = () => places[places.length - 1] ?? null;

/**
 * The place in the navigation for the page's ⋮, or null: then it stays in the header.
 *
 * r9f: read and followed in the layout phase, where the place is offered. With
 * useSyncExternalStore the header heard of the place only after the browser had painted.
 */
export function useKitoNavMenuPlace(): HTMLElement | null {
  const [place, setPlace] = useState<HTMLElement | null>(newest);
  useLayoutEffect(() => {
    const read = () => setPlace(newest());
    read();
    return subscribe(read);
  }, []);
  return place;
}

/** How long the header leaves the ⋮ out when no navigation comes at all. */
export const KITO_NAV_MENU_WAIT_MS = 4000;

/**
 * Whether the header leaves its ⋮ out, on a phone in Mizu (`on`): it belongs in the navigation,
 * which comes with the page or a moment later. At the start it stood in the pill at the top
 * until then, with its red dot (r9f, 01.01.2027). Should no navigation come, the header has it
 * after all, so that the menu is never out of reach.
 */
export function useKitoNavMenuWait(on: boolean, place: HTMLElement | null): boolean {
  const [late, setLate] = useState(false);
  const waiting = on && !place;
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setLate(true), KITO_NAV_MENU_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  return waiting && (offered || !late);
}
