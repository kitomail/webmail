"use client";

import { useEffect } from "react";
import type { RefObject } from "react";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import { isKitoSideways } from "@/lib/kito-phone-swipe";

/** kitomail: how long the content takes to swing back after a pull past its end. */
export const KITO_BOUNCE_MS = 350;
/** A finger that rests this long before moving is a hold (long press, day picking), not a swipe or scroll. */
export const KITO_HOLD_MS = 400;
const BOUNCE_EASING = "cubic-bezier(0.25, 1.3, 0.5, 1)";

/**
 * Curve B (12.12.2026, "wie Apple"): damped from the first pixel, never
 * further than the pane is tall. `distance` is the finger's travel past the end.
 */
export function kitoBounceOffset(distance: number, paneHeight: number): number {
  if (!distance || paneHeight <= 0) return 0;
  const d = Math.abs(distance);
  const out = (1 - 1 / ((d * 0.55) / paneHeight + 1)) * paneHeight;
  return Math.sign(distance) * out;
}

/**
 * The axis a gesture is locked to from its first movement: sideways only
 * within 20° of the horizontal (the same limit as the page swipe), so a
 * diagonal scrolls up and down.
 */
export function kitoGestureAxis(dx: number, dy: number): "x" | "y" | null {
  if (dx === 0 && dy === 0) return null;
  return isKitoSideways(dx, dy) ? "x" : "y";
}

interface Options {
  /** The calendar's scroll container. */
  rootRef: RefObject<HTMLElement | null>;
  /** The sticky head that stays put while the content bounces. */
  headerRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  /**
   * Hold a sideways gesture still vertically (Day, Month). Off for the Week,
   * which scrolls sideways itself: there a sideways gesture is left to iOS.
   */
  lockAxis?: boolean;
}

/**
 * kitomail (12.12.2026), phone calendar only:
 *  - a gesture keeps the axis of its first movement: begun sideways, the
 *    content does not scroll up or down (the swipe in calendar-app pages on
 *    release); begun up or down, it scrolls as usual;
 *  - pulled past the top or bottom, only the content under the head follows,
 *    damped (curve B), and swings back on release. iOS' own bounce stays off
 *    (kitomail.css), it would carry the head along.
 * A finger that rests first (long press, picking days in Month) is left alone.
 */
export function useKitoTouchAxis({ rootRef, headerRef, enabled, lockAxis = true }: Options) {
  useEffect(() => {
    const root = rootRef.current;
    if (!enabled || !root) return;

    let start: { x: number; y: number; t: number } | null = null;
    let lastY = 0;
    let axis: "x" | "y" | "hold" | null = null;
    let over = 0;
    let targets: HTMLElement[] = [];
    let clearTimer: ReturnType<typeof setTimeout> | null = null;

    const collect = () => {
      const header = headerRef.current;
      const parent = header?.parentElement;
      if (!header || !parent) return [];
      return Array.from(parent.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && el !== header && !/sentinel/.test(el.dataset.testid ?? ""),
      );
    };

    const paint = (px: number, animate: boolean) => {
      for (const el of targets) {
        el.style.transition = animate ? `transform ${KITO_BOUNCE_MS}ms ${BOUNCE_EASING}` : "none";
        el.style.transform = px ? `translate3d(0, ${px}px, 0)` : "";
      }
    };

    const release = () => {
      if (over !== 0) {
        const settled = targets;
        paint(0, true);
        if (clearTimer) clearTimeout(clearTimer);
        clearTimer = setTimeout(() => { for (const el of settled) el.style.transition = ""; }, KITO_BOUNCE_MS + 50);
      }
      over = 0;
      start = null;
      axis = null;
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) { start = null; axis = null; return; }
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, t: Date.now() };
      lastY = t.clientY;
      axis = null;
      over = 0;
      targets = collect();
    };

    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 1) return;
      const t = e.touches[0];
      if (axis === null) {
        if (Date.now() - start.t > KITO_HOLD_MS) { axis = "hold"; return; }
        axis = kitoGestureAxis(t.clientX - start.x, t.clientY - start.y);
        if (axis === null) return;
      }
      if (axis === "hold") return;
      if (axis === "x") {
        if (lockAxis && e.cancelable) e.preventDefault();
        return;
      }
      const step = t.clientY - lastY;
      lastY = t.clientY;
      const max = root.scrollHeight - root.clientHeight;
      const atTop = root.scrollTop <= 0;
      const atBottom = root.scrollTop >= max - 1;
      if (over === 0 && !((atTop && step > 0) || (atBottom && step < 0))) return;
      over += step;
      if ((over > 0 && atTop) || (over < 0 && atBottom)) {
        if (e.cancelable) e.preventDefault();
        if (!prefersReducedMotion()) paint(kitoBounceOffset(over, root.clientHeight), false);
      } else {
        over = 0;
        paint(0, false);
      }
    };

    root.addEventListener("touchstart", onStart, { passive: true });
    root.addEventListener("touchmove", onMove, { passive: false });
    root.addEventListener("touchend", release, { passive: true });
    root.addEventListener("touchcancel", release, { passive: true });
    return () => {
      root.removeEventListener("touchstart", onStart);
      root.removeEventListener("touchmove", onMove);
      root.removeEventListener("touchend", release);
      root.removeEventListener("touchcancel", release);
      if (clearTimer) clearTimeout(clearTimer);
      for (const el of targets) { el.style.transform = ""; el.style.transition = ""; }
    };
  }, [rootRef, headerRef, enabled, lockAxis]);
}
