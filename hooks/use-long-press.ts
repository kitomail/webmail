"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const LONG_PRESS_DURATION = 500;
const MOVE_THRESHOLD = 10;
// kitomail: the pressed look waits until the finger has rested this long, so a
// swipe that starts on a row does not flash it (as in iOS lists). Measured on
// an iPhone: a swipe leaves the 10 px threshold within 10-70 ms.
const PRESS_FEEDBACK_DELAY = 150;

export function useLongPress(
  onLongPress: (position: { clientX: number; clientY: number }) => void,
  enabled: boolean = true
) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startPosRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);
  const [isPressed, setIsPressed] = useState(false);

  const clearPressTimer = useCallback(() => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  }, []);

  const cancel = useCallback(() => {
    clearPressTimer();
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startPosRef.current = null;
    setIsPressed(false);
  }, [clearPressTimer]);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      // Another finger on the screen: a pinch or a two-finger tap, no press.
      cancel();
      if (!enabled || e.touches.length > 1) return;
      const touch = e.touches[0];
      startPosRef.current = { x: touch.clientX, y: touch.clientY };
      firedRef.current = false;
      clearPressTimer();
      pressTimerRef.current = setTimeout(() => {
        pressTimerRef.current = null;
        setIsPressed(true);
      }, PRESS_FEEDBACK_DELAY);

      timerRef.current = setTimeout(() => {
        firedRef.current = true;
        clearPressTimer();
        setIsPressed(false);
        onLongPress({ clientX: touch.clientX, clientY: touch.clientY });
      }, LONG_PRESS_DURATION);
    },
    [cancel, enabled, onLongPress, clearPressTimer]
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!startPosRef.current || !timerRef.current) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - startPosRef.current.x);
      const dy = Math.abs(touch.clientY - startPosRef.current.y);
      if (dx > MOVE_THRESHOLD || dy > MOVE_THRESHOLD) {
        cancel();
      }
    },
    [cancel]
  );

  const onTouchEnd = useCallback(
    (e: React.TouchEvent) => {
      if (firedRef.current) {
        e.preventDefault();
      }
      cancel();
      firedRef.current = false;
    },
    [cancel]
  );

  const onTouchCancel = useCallback(() => {
    cancel();
    firedRef.current = false;
  }, [cancel]);

  // kitomail: Android fires `contextmenu` during a long press as well. While a
  // finger is down this takes the event over: the browser's and the app's menu
  // stay shut, and the long press fires now if its timer hasn't yet (once only).
  const takeOverContextMenu = useCallback(
    (e: { preventDefault: () => void; stopPropagation: () => void }) => {
      if (!enabled || !startPosRef.current) return false;
      e.preventDefault();
      e.stopPropagation();
      if (!firedRef.current) {
        const pos = startPosRef.current;
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        firedRef.current = true;
        clearPressTimer();
        setIsPressed(false);
        onLongPress({ clientX: pos.x, clientY: pos.y });
      }
      return true;
    },
    [enabled, onLongPress, clearPressTimer]
  );

  // `handlers` holds only the touch handlers, safe to spread onto a DOM
  // element; spreading the whole result would put `isPressed` on it.
  const handlers = useMemo(
    () => ({ onTouchStart, onTouchEnd, onTouchMove, onTouchCancel }),
    [onTouchStart, onTouchEnd, onTouchMove, onTouchCancel]
  );
  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return { onTouchStart, onTouchEnd, onTouchMove, onTouchCancel, isPressed, handlers, takeOverContextMenu };
}
