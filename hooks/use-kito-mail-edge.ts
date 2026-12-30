"use client";

import { useSyncExternalStore } from "react";

function readEdge(): string | null {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return null;
  const px = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(px) && px > 0 ? `${Math.round(px * 100) / 100}px` : "16px";
}

function subscribe(onChange: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") return () => {};
  // The text size is an attribute, class or style of the root (Settings > Accessibility).
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true });
  window.addEventListener("resize", onChange);
  return () => {
    observer.disconnect();
    window.removeEventListener("resize", onChange);
  };
}

const never = () => () => {};
const none = () => null;

/** The edge in pixels for a mail's frame; null where kitomail's edge does not apply. */
export function useKitoMailEdge(enabled: boolean): string | null {
  return useSyncExternalStore(enabled ? subscribe : never, enabled ? readEdge : none, none);
}
