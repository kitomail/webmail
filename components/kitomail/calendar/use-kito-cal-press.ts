"use client";

import { useEffect, useRef, type RefObject, type TouchEvent as ReactTouchEvent } from "react";
import type { KitoCalDrag } from "@/components/kitomail/calendar/kito-cal-lift";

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
 *
 * r8i (27.12.2026): a long press may answer with what it has lifted (KitoCalDrag): the finger then
 * moves that until it is up. `lifts` says that there may be such an answer: the page must not
 * scroll under it, and a touch can only be kept from scrolling by a listener that was there first.
 */
export function useKitoCalPress(
  ref: RefObject<HTMLElement | null>,
  { onTap, onPress, lifts = false }: {
    onTap: (target: Element) => void;
    onPress?: (target: Element, point: KitoPoint) => KitoCalDrag | void;
    lifts?: boolean;
  },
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
    let held: { id: number; drag: KitoCalDrag; target: Element } | null = null;
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      start = null;
    };
    const keepStill = (e: Event) => {
      if (held && e.cancelable) e.preventDefault();
    };
    const letGo = (dropped: boolean) => {
      if (!held) return;
      const { drag, target } = held;
      held = null;
      target.removeEventListener("touchmove", keepStill);
      target.removeEventListener("touchend", onLift);
      if (dropped) drag.drop();
      else drag.cancel();
    };
    const onDown = (e: PointerEvent) => {
      if (held) return;
      stop();
      if (!e.isPrimary || e.button !== 0 || !(e.target instanceof Element) || !handlers.current.onPress) return;
      const target = e.target;
      const point = { x: e.clientX, y: e.clientY };
      start = point;
      timer = setTimeout(() => {
        stop();
        quietUntil = Infinity;
        const drag = handlers.current.onPress?.(target, point);
        if (!drag) return;
        held = { id: e.pointerId, drag, target };
        // The page the event was on may go while the finger is down: its touches still end up here.
        try { root.setPointerCapture?.(e.pointerId); } catch { /* lifted just now */ }
        target.addEventListener("touchmove", keepStill, { passive: false });
        target.addEventListener("touchend", onLift, { passive: false });
      }, KITO_CAL_PRESS_MS);
    };
    const onMove = (e: PointerEvent) => {
      if (held) {
        if (e.pointerId === held.id) held.drag.move({ x: e.clientX, y: e.clientY });
        return;
      }
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLACK) stop();
    };
    const onUp = (e: PointerEvent) => {
      if (held && e.pointerId !== held.id) return;
      letGo(e.type === "pointerup");
      stop();
      if (quietUntil === Infinity) quietUntil = performance.now() + NO_TAP_MS;
    };
    // Lifted, the finger must not tap what the long press has just opened under it.
    const onLift = (e: Event) => {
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
    if (lifts) root.addEventListener("touchmove", keepStill, { passive: false });
    root.addEventListener("scroll", stop, { passive: true });
    root.addEventListener("click", onClick);
    root.addEventListener("contextmenu", onMenu);
    return () => {
      letGo(false);
      stop();
      root.removeEventListener("pointerdown", onDown);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerup", onUp);
      root.removeEventListener("pointercancel", onUp);
      root.removeEventListener("touchend", onLift);
      root.removeEventListener("touchmove", keepStill);
      root.removeEventListener("scroll", stop);
      root.removeEventListener("click", onClick);
      root.removeEventListener("contextmenu", onMenu);
    };
  }, [ref, lifts]);
}
