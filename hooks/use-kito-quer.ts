"use client";

import { createContext, useContext, useEffect, useSyncExternalStore } from "react";

/**
 * kitomail (r5x, 18.12.2026): a phone held on its side. The window is then wider than
 * 767 px and Bulwark shows its desktop; in the preview of Files the phone's own view stays
 * instead - photos fill the screen, a PDF fills the width and scrolls, a text runs across the
 * width, a video fills the height. The bars come with a tap and go with the next one; ‹ › and a
 * swipe go only from photo to photo, every other file is shown alone.
 *
 * A screen no taller than 500 px, on its side and driven by touch: a phone, not a tablet (an
 * iPad on its side is 744 px tall and more) and not a narrow desktop window.
 */
export const KITO_QUER_QUERY = "(orientation: landscape) and (pointer: coarse) and (max-height: 500px)";

/** The mark on <html> while a preview is open on its side (kitomail.css, 1z-z133). */
export const KITO_QUER_ATTR = "data-kito-quer";

function querList(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(KITO_QUER_QUERY) : null;
}

function subscribe(onChange: () => void): () => void {
  const list = querList();
  if (!list) return () => {};
  list.addEventListener?.("change", onChange);
  return () => list.removeEventListener?.("change", onChange);
}

/** Whether the screen is a phone on its side. */
export function isKitoQuerScreen(): boolean {
  return querList()?.matches ?? false;
}

export function useKitoQuerScreen(): boolean {
  return useSyncExternalStore(subscribe, isKitoQuerScreen, () => false);
}

/**
 * True inside a preview of Files shown on its side (set by files-app.tsx around its previews).
 * Under it useKitoPhone() stays true, so the preview keeps the phone's view.
 */
export const KitoQuerContext = createContext(false);

export function useKitoQuer(): boolean {
  return useContext(KitoQuerContext);
}

/**
 * The bars of a preview on its side (PreviewShell): `tap` shows or hides them a moment after a
 * tap - a second tap in that moment is the content's own (a double tap zooms) and changes
 * nothing; `toggle` at once, for a picture that already waited for its double tap.
 */
export interface KitoQuerBars {
  tap: () => void;
  toggle: () => void;
}

export const KitoQuerBarsContext = createContext<KitoQuerBars | null>(null);

/** How long a tap waits for a second one before the bars come or go. */
export const KITO_QUER_TAP_MS = 300;

/**
 * The files ‹ › and a swipe go through on its side: from a photo only the folder's photos; any
 * other file has none (null) and is shown alone.
 */
export function kitoQuerSwipeNames(names: string[], shown: string, isPhoto: (name: string) => boolean): string[] | null {
  if (!isPhoto(shown)) return null;
  return names.filter(isPhoto);
}

/** Sets the mark on <html> while `active`. */
export function useKitoQuerMark(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const html = document.documentElement;
    html.setAttribute(KITO_QUER_ATTR, "");
    return () => html.removeAttribute(KITO_QUER_ATTR);
  }, [active]);
}
