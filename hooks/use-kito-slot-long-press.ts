"use client";

import { useCallback, useEffect, useRef } from "react";
import type { TouchEvent as ReactTouchEvent } from "react";

/** kitomail: how long a finger rests on an empty hour before a new event opens (as Bulwark's long press). */
export const KITO_SLOT_LONG_PRESS_MS = 500;
/** Moving the finger further than this is scrolling, not a long press. */
const MOVE_THRESHOLD = 10;

/**
 * kitomail (12.12.2026): on the phone an empty hour opens "New event"
 * on a long press, like Apple Calendar; a short tap does nothing, so a tap
 * after scrolling never opens the form by accident. The lower half of an hour
 * starts the event at half past, as Bulwark's click does.
 */
export function useKitoSlotLongPress(
  enabled: boolean,
  onCreate: (day: Date, hour: number, minute: number) => void,
) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);

  useEffect(() => cancel, [cancel]);

  return useCallback((day: Date, hour: number) => {
    if (!enabled) return {};
    return {
      onTouchStart: (e: ReactTouchEvent<HTMLElement>) => {
        cancel();
        fired.current = false;
        if (e.touches.length !== 1) return;
        const touch = e.touches[0];
        const rect = e.currentTarget.getBoundingClientRect();
        start.current = { x: touch.clientX, y: touch.clientY };
        const minute = rect.height > 0 && touch.clientY - rect.top >= rect.height / 2 ? 30 : 0;
        timer.current = setTimeout(() => {
          timer.current = null;
          start.current = null;
          fired.current = true;
          onCreate(day, hour, minute);
        }, KITO_SLOT_LONG_PRESS_MS);
      },
      onTouchMove: (e: ReactTouchEvent<HTMLElement>) => {
        if (!start.current) return;
        const touch = e.touches[0];
        if (Math.abs(touch.clientX - start.current.x) > MOVE_THRESHOLD
          || Math.abs(touch.clientY - start.current.y) > MOVE_THRESHOLD) cancel();
      },
      onTouchEnd: (e: ReactTouchEvent<HTMLElement>) => {
        // The finger lifting after a long press must not also count as a tap.
        if (fired.current && e.cancelable) e.preventDefault();
        fired.current = false;
        cancel();
      },
      onTouchCancel: () => {
        fired.current = false;
        cancel();
      },
    };
  }, [enabled, onCreate, cancel]);
}
