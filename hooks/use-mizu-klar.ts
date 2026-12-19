"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * kitomail (Mizu 2.0, 17.12.2026): an insider extra - the light sheets as
 * clear glass. Five quick taps on the title "Appearance" (Settings on the
 * phone, design Mizu) turn it on, five more turn it off. No switch and no text:
 * it is told to insiders. Kept on this device only (localStorage); the boot
 * script (lib/boot-skeleton/kito-body-skin.ts) puts the mark on <html> before
 * the first frame. The look is in kitomail.css (html[data-kito-mz2], 1z-z131).
 */
export const MIZU_KLAR_KEY = "kito-mz2";
export const MIZU_KLAR_ATTR = "data-kito-mz2";
/** Sent when the taps turn Mizu 2.0 on: components/kitomail/mizu2-welcome.tsx greets it. */
export const MIZU_KLAR_WELCOME_EVENT = "kito-mz2-welcome";
const TAPS = 5;
const WINDOW_MS = 2000;

export function readMizuKlar(): boolean {
  try {
    return typeof localStorage !== "undefined" && localStorage.getItem(MIZU_KLAR_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMizuKlar(on: boolean): void {
  try {
    if (on) localStorage.setItem(MIZU_KLAR_KEY, "1");
    else localStorage.removeItem(MIZU_KLAR_KEY);
  } catch {
    // No storage: it lasts until the page reloads.
  }
  if (typeof document === "undefined") return;
  if (on) document.documentElement.setAttribute(MIZU_KLAR_ATTR, "");
  else document.documentElement.removeAttribute(MIZU_KLAR_ATTR);
}

/**
 * Counts quick taps on the title of the sheet the given element sits in; five
 * within two seconds switch Mizu 2.0. Only while `enabled`.
 */
export function useMizuKlarTitleTaps(enabled: boolean, inside: RefObject<HTMLElement | null>): void {
  const taps = useRef<number[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const title = inside.current?.closest("[data-kito-dialog-sheet]")?.querySelector("[data-kito-sheet-title]");
    if (!title) return;
    const onTap = () => {
      const now = Date.now();
      taps.current = [...taps.current.filter((t) => now - t < WINDOW_MS), now];
      if (taps.current.length >= TAPS) {
        taps.current = [];
        const on = !readMizuKlar();
        setMizuKlar(on);
        if (on) window.dispatchEvent(new Event(MIZU_KLAR_WELCOME_EVENT));
      }
    };
    title.addEventListener("click", onTap);
    return () => title.removeEventListener("click", onTap);
  }, [enabled, inside]);
}
