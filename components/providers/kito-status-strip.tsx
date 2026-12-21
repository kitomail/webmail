"use client";

import { useEffect } from "react";
import { KITO_PHONE_QUERY } from "@/hooks/use-kito-phone";

/**
 * kitomail (r6j, 20.12.2026, phone): keeps the iPhone's status bar in the page's colour while a
 * sheet or action sheet is open. iOS tints the status bar after a real, opaque element along the
 * top edge of the page; without one it takes the half-clear dimming behind a sheet and turns grey,
 * and stays grey for about a second after the sheet closes. A drawn line (a pseudo-element) does
 * not count, and an element needs at least 5 px.
 *
 * While a dimming is on the page this adds one such element (`data-kito-status-strip`) at the top,
 * under the dimming, and takes it away again with the dimming. Its size, layer and colours are set
 * in kitomail.css, which draws it.
 */

const SHEET_DIMMING = "[data-kito-sheet-backdrop], [data-kito-action-backdrop]";
const DRAWER_DIMMING = "[data-drawer-scrim]";
export const KITO_STATUS_STRIP = "data-kito-status-strip";

export type KitoStatusStripKind = "sheet" | "drawer";

/** Which dimming is on the page: a sheet's (it lies over the sidebar), the sidebar's, or none. */
export function kitoStatusStripKind(doc: Document): KitoStatusStripKind | null {
  if (doc.querySelector(SHEET_DIMMING)) return "sheet";
  if (doc.querySelector(DRAWER_DIMMING)) return "drawer";
  return null;
}

/** Whether a dimming is on the page. */
export function kitoStatusStripWanted(doc: Document): boolean {
  return kitoStatusStripKind(doc) !== null;
}

/** Adds, marks or removes the element as `kind` says (true = "sheet"); returns it, if there is one. */
export function kitoStatusStripSync(doc: Document, kind: KitoStatusStripKind | boolean | null): HTMLElement | null {
  let strip = doc.querySelector<HTMLElement>(`[${KITO_STATUS_STRIP}]`);
  if (!kind) {
    strip?.remove();
    return null;
  }
  const value = kind === true ? "sheet" : kind;
  if (!strip) {
    strip = doc.createElement("div");
    strip.setAttribute("aria-hidden", "true");
    doc.body.appendChild(strip);
  }
  if (strip.getAttribute(KITO_STATUS_STRIP) !== value) strip.setAttribute(KITO_STATUS_STRIP, value);
  return strip;
}

export function KitoStatusStrip() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function" || !document.body) return;
    const phone = window.matchMedia(KITO_PHONE_QUERY);
    const sync = () => kitoStatusStripSync(document, phone.matches ? kitoStatusStripKind(document) : null);
    // Only the coming and going of elements matters; many changes at once are looked at once.
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        sync();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    sync();
    return () => {
      observer.disconnect();
      kitoStatusStripSync(document, false);
    };
  }, []);

  return null;
}
