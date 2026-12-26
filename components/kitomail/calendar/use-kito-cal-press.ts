"use client";

import { useEffect, useRef, type RefObject, type TouchEvent as ReactTouchEvent } from "react";

/** How long a finger rests before it is a long press (as in the rest of the app). */
export const KITO_CAL_PRESS_MS = 500;
/** Moving further than this is scrolling (px). */
const SLACK = 10;
/** The finger lifting after a long press or a swipe is no tap (ms). */
const NO_TAP_MS = 400;

/** Where the finger is on the screen (px). */
export interface KitoPoint {
  x: number;
  y: number;
}

/** The page's own swipe (calendar-app.tsx) turns pages; the block's views do that themselves or not at all. */
export const KITO_CAL_OWN_TOUCH = {
  onTouchStart: (e: ReactTouchEvent) => e.stopPropagation(),
  onTouchEnd: (e: ReactTouchEvent) => e.stopPropagation(),
};

/**
 * kitomail (r8a, 26.12.2026): tap and long press on `ref`, told by what was touched. One pair of
 * listeners for a whole view, passive, so they never hold up the scrolling.
 */
export function useKitoCalPress(
  ref: RefObject<HTMLElement | null>,
  { onTap, onPress }: { onTap: (target: Element) => void; onPress?: (target: Element, point: KitoPoint) => void },
) {
  const handlers = useRef({ onTap, onPress });
  useEffect(() => {
    handlers.current = { onTap, onPress };
  });
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let start: { x: number; y: number } | null = null;
    let quietUntil = 0;
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      start = null;
    };
    const onDown = (e: PointerEvent) => {
      stop();
      if (!e.isPrimary || e.button !== 0 || !(e.target instanceof Element) || !handlers.current.onPress) return;
      const target = e.target;
      const point = { x: e.clientX, y: e.clientY };
      start = point;
      timer = setTimeout(() => {
        stop();
        quietUntil = Infinity;
        handlers.current.onPress?.(target, point);
      }, KITO_CAL_PRESS_MS);
    };
    const onMove = (e: PointerEvent) => {
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLACK) stop();
    };
    const onUp = () => {
      stop();
      if (quietUntil === Infinity) quietUntil = performance.now() + NO_TAP_MS;
    };
    // Lifted, the finger must not tap what the long press has just opened under it.
    const onLift = (e: TouchEvent) => {
      if (performance.now() < quietUntil && e.cancelable) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (performance.now() < quietUntil) return;
      if (e.target instanceof Element) handlers.current.onTap(e.target);
    };
    // Android's own menu for a long press.
    const onMenu = (e: Event) => e.preventDefault();
    root.addEventListener("pointerdown", onDown, { passive: true });
    root.addEventListener("pointermove", onMove, { passive: true });
    root.addEventListener("pointerup", onUp, { passive: true });
    root.addEventListener("pointercancel", onUp, { passive: true });
    root.addEventListener("touchend", onLift, { passive: false });
    root.addEventListener("scroll", stop, { passive: true });
    root.addEventListener("click", onClick);
    root.addEventListener("contextmenu", onMenu);
    return () => {
      stop();
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onUp);
      root.removeEventListener("touchend", onLift);
      root.removeEventListener("scroll", stop);
      root.removeEventListener("click", onClick);
      root.removeEventListener("contextmenu", onMenu);
    };
  }, [ref]);
}
