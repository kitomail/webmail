"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { isKitoSideways, prefersReducedMotion } from "@/components/kitomail/calendar/kito-cal-bridge";
import { isKitoCalLifted } from "@/components/kitomail/calendar/kito-cal-lift";

export const KITO_CAL_PAGE_MS = 300;
const EASING = "cubic-bezier(.32,.72,0,1)";
/** A finger moves this far before it is a swipe or a scroll (px). */
const SLACK = 8;

/** Whether a finger that went (dx, dy) goes sideways; it keeps that for the whole gesture. */
export function goesSideways(dx: number, dy: number): boolean {
  return Math.abs(dx) > Math.abs(dy) * 1.3;
}

/** The page a swipe of `dx` in `ms` leads to: the next (1), the one before (-1) or none (0). */
export function pageOfSwipe(dx: number, ms: number, width: number): -1 | 0 | 1 {
  const far = Math.abs(dx) > width * 0.3;
  const fast = Math.abs(dx) > 24 && Math.abs(dx) / Math.max(1, ms) > 0.35;
  if (!far && !fast) return 0;
  return dx < 0 ? 1 : -1;
}

/** Ends the slide under way: one page turns at a time, whichever part of the view the finger is on. */
let finishSlide: (() => void) | null = null;

/**
 * kitomail (r8a, 26.12.2026): turns pages sideways. `window` holds `track` with three pages beside
 * each other; the track follows the finger and slides on to the next page or back. The finger moves
 * one element and nothing is drawn anew until the page is turned. Up and down stays the browser's
 * (touch-action: pan-y in kitomail.css). `page` names the page in the middle.
 *
 * r8c: `along` is the track of another part of the view that goes with it (the week's days above
 * its hours); it has a pager of its own for a finger there.
 *
 * r8i: gives a function that turns the page itself, for an event held at the side of the screen.
 */
export function useKitoCalPager(
  frame: RefObject<HTMLElement | null>,
  track: RefObject<HTMLElement | null>,
  page: string,
  onPage: (step: -1 | 1) => void,
  along?: RefObject<HTMLElement | null>,
): (step: -1 | 1) => void {
  const slide = useRef<((step: -1 | 1) => void) | null>(null);
  const turnPage = useCallback((step: -1 | 1) => {
    finishSlide?.();
    slide.current?.(step);
  }, []);
  const turn = useRef(onPage);
  useEffect(() => {
    turn.current = onPage;
  });
  // The new page is in the middle: the track goes back there with it, before anything is painted.
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.transform = "";
  }, [page, track]);

  useEffect(() => {
    const root = frame.current;
    if (!root || !track.current) return;
    // The other part may be drawn later than this one.
    const move = (transform: string, transition = "none") => {
      for (const el of [track.current, along?.current]) {
        if (!el) continue;
        el.style.transition = transition;
        el.style.transform = transform;
      }
    };
    let start: { id: number; x: number; y: number; t: number } | null = null;
    let sideways: boolean | null = null;
    let dx = 0;
    let quietUntil = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const rtl = () => getComputedStyle(root).direction === "rtl";

    const settle = (step: -1 | 0 | 1) => {
      const done = () => {
        if (timer) clearTimeout(timer);
        timer = null;
        if (finishSlide === done) finishSlide = null;
        if (step) turn.current(rtl() ? (-step as -1 | 1) : step);
      };
      if (prefersReducedMotion()) {
        move("");
        done();
        return;
      }
      move(step ? `translateX(${-step * 100}%)` : "", `transform ${KITO_CAL_PAGE_MS}ms ${EASING}`);
      finishSlide = done;
      timer = setTimeout(done, KITO_CAL_PAGE_MS);
    };
    slide.current = (step) => settle(rtl() ? (-step as -1 | 1) : step);
    const onDown = (e: PointerEvent) => {
      // The next swipe starts before the last page has come to rest.
      finishSlide?.();
      if (!e.isPrimary || e.button !== 0) return;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
      sideways = null;
      dx = 0;
    };
    const onMove = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      // The finger has an event now: back to where the page was.
      if (isKitoCalLifted()) {
        start = null;
        if (sideways) move("");
        return;
      }
      dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (sideways === null) {
        if (Math.hypot(dx, dy) < SLACK) return;
        sideways = goesSideways(dx, dy);
        if (sideways) root.setPointerCapture?.(e.pointerId);
      }
      if (!sideways) return;
      move(`translateX(${dx}px)`);
    };
    const onEnd = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const ms = performance.now() - start.t;
      const swiped = sideways === true;
      start = null;
      sideways = null;
      if (!swiped) return;
      quietUntil = performance.now() + 350;
      settle(e.type === "pointercancel" ? 0 : pageOfSwipe(dx, ms, root.clientWidth));
    };
    // Lifting the finger after a swipe is no tap on the day under it.
    const onClick = (e: MouseEvent) => {
      if (performance.now() >= quietUntil) return;
      e.preventDefault();
      e.stopPropagation();
    };
    root.addEventListener("pointerdown", onDown, { passive: true });
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerup", onEnd, { passive: true });
    root.addEventListener("pointercancel", onEnd, { passive: true });
    root.addEventListener("click", onClick, { capture: true });
    return () => {
      slide.current = null;
      if (timer) {
        clearTimeout(timer);
        finishSlide = null;
      }
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerup", onEnd);
      root.removeEventListener("pointercancel", onEnd);
      root.removeEventListener("click", onClick, { capture: true });
    };
  }, [frame, track, along]);
  return turnPage;
}

/**
 * A swipe sideways over a list (`ref`) that keeps scrolling up and down: `onStep` once per swipe.
 * Slanted ones count as scrolling (within 20 degrees, as in the rest of the calendar).
 */
export function useKitoCalSwipe(ref: RefObject<HTMLElement | null>, onStep: (step: -1 | 1) => void) {
  const latest = useRef(onStep);
  useEffect(() => {
    latest.current = onStep;
  });
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let start: { id: number; x: number; y: number; t: number } | null = null;
    let quietUntil = 0;
    const onDown = (e: PointerEvent) => {
      start = e.isPrimary && e.button === 0 ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
    };
    const onUp = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const ms = performance.now() - start.t;
      const sideways = isKitoSideways(dx, e.clientY - start.y);
      start = null;
      if (!sideways || !(Math.abs(dx) > 90 || (Math.abs(dx) > 30 && Math.abs(dx) / Math.max(1, ms) > 0.4))) return;
      quietUntil = performance.now() + 350;
      const forward = getComputedStyle(root).direction === "rtl" ? dx > 0 : dx < 0;
      latest.current(forward ? 1 : -1);
    };
    const onCancel = () => { start = null; };
    const onClick = (e: MouseEvent) => {
      if (performance.now() >= quietUntil) return;
      e.preventDefault();
      e.stopPropagation();
    };
    root.addEventListener("pointerdown", onDown, { passive: true });
    root.addEventListener("pointerup", onUp, { passive: true });
    root.addEventListener("pointercancel", onCancel, { passive: true });
    root.addEventListener("click", onClick, { capture: true });
    return () => {
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onCancel);
      root.removeEventListener("click", onClick, { capture: true });
    };
  }, [ref]);
}
