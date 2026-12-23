"use client";

import { useSyncExternalStore } from "react";
import { hasFullBleedCanvas } from "@/lib/email-full-bleed";
import type { MessageSpacing } from "@/stores/settings-store";

/**
 * kitomail (r7m, 23.12.2026): the one left edge of a mail on the phone with Mizu. The text of
 * every message starts where its subject, sender and attachment cards start: 1rem of the app,
 * the same `px-4` the composer uses, so it grows with the text size setting.
 *
 * A mail's HTML lives in a frame of its own, where a rem is the browser's 16px and not the
 * app's. So the frame gets the edge in pixels, read from the app's root.
 */
export const KITO_MAIL_EDGE = "1rem";

/**
 * The rules for a mail's frame: the edge on <html>, not on the body, so a wide mail that is
 * scaled down (lib/email-fit-width.ts) keeps it on both sides - as body padding the left one
 * shrank along and the right one was gone. The body's background still fills the frame.
 * Above and below, Bulwark's own 16px. The tripled :root keeps the edge where a mail's own
 * styles reset it (`html, body { padding: 0 !important }` is common in newsletters).
 */
export function kitoMailFrameCss(edge: string): string {
  return `:root:root:root { padding-inline: ${edge} !important; } body { padding: 16px 0; }`;
}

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

/** Word and Outlook keep their margins in print-only @page rules, so they always need ours. */
export function isWordMailHtml(html: string): boolean {
  return /class=["']?(?:Mso|WordSection)|<o:p[\s>/]|urn:schemas-microsoft-com:office:office/i.test(html);
}

/**
 * Whether a mail runs to the screen's edge: "Edge to edge" in the settings, or a mail with a
 * coloured canvas of its own, around which our edge would show as a frame.
 */
export function mailDropsGutter(html: string, hasStyleTag: boolean, spacing: MessageSpacing): boolean {
  if (spacing === "edge") return true;
  return spacing === "auto" && hasStyleTag && !isWordMailHtml(html) && hasFullBleedCanvas(html);
}
