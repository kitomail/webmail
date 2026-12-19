"use client";

import { useSyncExternalStore } from "react";

/**
 * kitomail: which design (Bulwark theme with a skin) is active, read from the
 * marker Bulwark sets: `data-theme-skin="<theme id>"` on <body>, on <html>
 * while the page boots (lib/theme-loader.ts). Null when no skin is active,
 * on the server, or before the page has a body.
 *
 * Shimo is the design "kitomail", Mizu the design "mizu". Behaviour that only
 * Mizu has (the floating navigation button) asks `useKitoDesign() === KITO_DESIGN_MIZU`.
 */
export const KITO_DESIGN_MIZU = "mizu";

const ATTR = "data-theme-skin";

export function readKitoDesign(): string | null {
  if (typeof document === "undefined") return null;
  return document.body?.getAttribute(ATTR) ?? document.documentElement.getAttribute(ATTR);
}

function subscribe(onChange: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: [ATTR] });
  if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: [ATTR] });
  return () => observer.disconnect();
}

export function useKitoDesign(): string | null {
  return useSyncExternalStore(subscribe, readKitoDesign, () => null);
}
