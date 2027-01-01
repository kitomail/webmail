"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SwipeSide = "left" | "right";

/** Horizontal travel before a touch is claimed as a swipe rather than a tap/scroll. */
const ACTIVATION = 12;
/**
 * kitomail: a short swipe opens the row on its action button and stays open
 * there; only a long swipe (half the row) fires at once. Release past this
 * offset (px) opens the row.
 */
export const SWIPE_REVEAL_DISTANCE = 40;
/** Where an open row rests: the width of the action button it shows. */
export const SWIPE_OPEN_OFFSET = 80;
/** A swipe this far across the row (share of its width) fires on release. */
export const SWIPE_FULL_SHARE = 0.5;
/** kitomail: a fast swipe (finger still this fast on release, px/ms) fires from this share of the row on. */
export const SWIPE_FLICK_SPEED = 0.8;
export const SWIPE_FLICK_SHARE = 0.3;
/** Row width assumed when none could be measured (tests). */
const FALLBACK_WIDTH = 360;
/** Kept for callers that read it: the reveal distance. */
export const SWIPE_COMMIT_DISTANCE = SWIPE_REVEAL_DISTANCE;
const LEAN = 4;

let mountedRows = 0;
let blockThisMove = false;
let multiTouchGeneration = 0;
/** The open row's close: only one row stands open at a time. */
let closeOpenRow: (() => void) | null = null;

function holdScroll(e: TouchEvent) {
  if (blockThisMove && e.cancelable) e.preventDefault();
  blockThisMove = false;
}

function noteMultiTouch(e: TouchEvent) {
  if (e.touches.length > 1) {
    multiTouchGeneration++;
    blockThisMove = false;
  }
}

function useScrollHold(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    if (mountedRows++ === 0) {
      window.addEventListener("touchmove", holdScroll, { passive: false });
      window.addEventListener("touchstart", noteMultiTouch, { passive: true });
    }
    return () => {
      if (--mountedRows === 0) {
        window.removeEventListener("touchmove", holdScroll);
        window.removeEventListener("touchstart", noteMultiTouch);
      }
    };
  }, [enabled]);
}

function findTouch(list: React.TouchList | undefined, id: number | undefined): React.Touch | undefined {
  if (!list || list.length === 0) return undefined;
  if (id === undefined) return list[0];
  for (let i = 0; i < list.length; i++) {
    if (list[i].identifier === id) return list[i];
  }
  return undefined;
}

export interface UseSwipeActionsOptions {
  /** Off on desktop / when neither side has an action. */
  enabled?: boolean;
  /** Whether a left-swipe (finger moves left) has an action configured. */
  hasLeft: boolean;
  /** Whether a right-swipe (finger moves right) has an action configured. */
  hasRight: boolean;
  /** Fired for a long swipe on release, or when the open row's button is tapped. */
  onCommit: (side: SwipeSide) => void;
}

export interface UseSwipeActionsResult {
  swipeHandlers: {
    onTouchStart: (e: React.TouchEvent) => void;
    onTouchMove: (e: React.TouchEvent) => void;
    onTouchEnd: (e?: React.TouchEvent) => void;
    onTouchCancel: () => void;
  };
  /** Current horizontal offset of the row, in px. 0 when idle. */
  offsetX: number;
  /** The side currently being revealed, or null when idle. */
  side: SwipeSide | null;
  /** True once the finger is past the long-swipe distance (release would fire). */
  willCommit: boolean;
  /** The finger is on the row: no transition while it follows. */
  dragging: boolean;
  /** The row stands open on its action button. */
  open: SwipeSide | null;
  /** Fire the open row's action (its button was tapped). */
  commitOpen: () => void;
  /** Close an open row. */
  close: () => void;
  /** True for a beat after a swipe (or a tap that closed an open row) so the caller can suppress the tap. */
  consumeTap: () => boolean;
}

/**
 * Horizontal swipe actions for a list row. Pair with
 * `touch-action: pan-y pinch-zoom` on the swiped element so vertical scrolling
 * and pinch zoom stay native while horizontal single-finger drags are handled here.
 *
 * kitomail: a short swipe opens the row on the action's button and leaves it
 * open (nothing happens yet); tapping the button fires the action. A long
 * swipe, across half the row, fires on release. A tap elsewhere, a scroll or
 * another row opening closes it.
 *
 * A right-swipe (finger moves right, `offsetX > 0`) maps to the caller's
 * "right" action; a left-swipe maps to "left". A side with no configured
 * action resists hard so the row barely moves.
 */
export function useSwipeActions({
  enabled = true,
  hasLeft,
  hasRight,
  onCommit,
}: UseSwipeActionsOptions): UseSwipeActionsResult {
  const start = useRef<{ id: number | undefined; x: number; y: number; gen: number; base: number; width: number; onAction: boolean } | null>(null);
  const claimed = useRef(false);
  const multiTouch = useRef(false);
  const justSwiped = useRef(false);
  const [offsetX, setOffsetXState] = useState(0);
  // kitomail: the offset as of the last move, read on release. The state can
  // lag a fast swipe by a render, and the release would see a shorter swipe.
  const offsetRef = useRef(0);
  const setOffsetX = useCallback((value: number) => {
    offsetRef.current = value;
    setOffsetXState(value);
  }, []);
  // The finger's speed along the row on its last move (px/ms), for a fast swipe.
  const velocity = useRef({ x: 0, t: 0, v: 0 });
  const [dragging, setDragging] = useState(false);
  const [open, setOpen] = useState<SwipeSide | null>(null);
  const widthRef = useRef(FALLBACK_WIDTH);
  // A row that slid out comes back shortly after, unless it is gone by then.
  const backTimer = useRef<number | undefined>(undefined);
  const comeBack = useCallback(() => {
    window.clearTimeout(backTimer.current);
    backTimer.current = window.setTimeout(() => setOffsetX(0), 260);
  }, [setOffsetX]);
  useEffect(() => () => window.clearTimeout(backTimer.current), []);
  useScrollHold(enabled);

  const canGo = useCallback(
    (dx: number) => (dx < 0 ? hasLeft : hasRight),
    [hasLeft, hasRight],
  );

  const close = useCallback(() => {
    setOpen(null);
    setOffsetX(0);
    if (closeOpenRow === closeRef.current) closeOpenRow = null;
  }, [setOffsetX]);
  const closeRef = useRef(close);
  closeRef.current = close;

  // An open row closes when the list scrolls.
  useEffect(() => {
    if (!open) return;
    const onScroll = () => closeRef.current();
    window.addEventListener("scroll", onScroll, true);
    return () => window.removeEventListener("scroll", onScroll, true);
  }, [open]);

  // Unmounted while open: nothing left to close.
  useEffect(() => () => {
    if (closeOpenRow === closeRef.current) closeOpenRow = null;
  }, []);

  const reset = useCallback(() => {
    start.current = null;
    claimed.current = false;
    blockThisMove = false;
    setDragging(false);
  }, []);

  /** Another finger came down: a pinch, never a swipe. The row goes back to where it stood. */
  const callOff = useCallback(() => {
    multiTouch.current = true;
    reset();
    setOffsetX(open ? (open === "right" ? SWIPE_OPEN_OFFSET : -SWIPE_OPEN_OFFSET) : 0);
  }, [reset, setOffsetX, open]);

  const onTouchStart = useCallback(
    (e: React.TouchEvent) => {
      if (!enabled) return;
      if (e.touches.length !== 1) { callOff(); return; }
      multiTouch.current = false;
      const t = e.touches[0];
      const width = (e.currentTarget as HTMLElement | null)?.getBoundingClientRect?.().width;
      if (width && width > 0) widthRef.current = width;
      // Another row stands open: this touch closes it first.
      if (closeOpenRow && closeOpenRow !== closeRef.current) closeOpenRow();
      // A touch on the open row's button: its click runs the action, so the
      // touch must not close the row first.
      const onAction = !!(e.target as Element | null)?.closest?.('[data-swipe-action]');
      start.current = { id: t.identifier, x: t.clientX, y: t.clientY, gen: multiTouchGeneration, base: open ? offsetX : 0, width: widthRef.current, onAction };
      velocity.current = { x: t.clientX, t: 0, v: 0 };
      claimed.current = false;
      blockThisMove = false;
    },
    [enabled, open, offsetX, callOff],
  );

  const onTouchMove = useCallback(
    (e: React.TouchEvent) => {
      if (!start.current) return;
      const t = findTouch(e.touches, start.current.id);
      if (!t || e.touches.length !== 1 || multiTouch.current || start.current.gen !== multiTouchGeneration) { callOff(); return; }
      const now = typeof performance !== "undefined" ? performance.now() : Date.now();
      const last = velocity.current;
      if (last.t && now > last.t) velocity.current = { x: t.clientX, t: now, v: (t.clientX - last.x) / (now - last.t) };
      else velocity.current = { x: t.clientX, t: now, v: 0 };
      const moved = t.clientX - start.current.x;
      const dy = t.clientY - start.current.y;

      if (!claimed.current) {
        const ax = Math.abs(moved);
        const ay = Math.abs(dy);
        if (ax > ACTIVATION && ax > ay) {
          if (e.cancelable === false) {
            start.current = null;
            return;
          }
          claimed.current = true;
          setDragging(true);
        } else if (ay > ACTIVATION) {
          // Vertical scroll — hand it back to the list.
          start.current = null;
          return;
        } else {
          if (ax >= LEAN && ax > ay * 2) blockThisMove = true;
          return;
        }
      }
      blockThisMove = true;
      const dx = start.current.base + moved;
      const limit = start.current.width;
      // A swipe toward a side with no action resists to a token nudge.
      setOffsetX(canGo(dx) ? Math.max(-limit, Math.min(limit, dx)) : dx * 0.15);
    },
    [canGo, setOffsetX, callOff],
  );

  const onTouchEnd = useCallback((e?: React.TouchEvent) => {
    const remaining = e?.touches?.length ?? 0;
    const began = start.current;
    const multi = multiTouch.current || remaining > 0 || (began !== null && began.gen !== multiTouchGeneration);
    const endedTracked = !e?.changedTouches || !began || findTouch(e.changedTouches, began.id) !== undefined;
    if (multi || !endedTracked) {
      callOff();
      multiTouch.current = remaining > 0;
      return;
    }
    if (!began) { reset(); return; }
    if (!claimed.current) {
      // A tap on an open row closes it instead of opening the message; a tap
      // on its button is left to the button.
      if (open && !began.onAction) {
        justSwiped.current = true;
        close();
      }
      reset();
      return;
    }
    justSwiped.current = true;
    const offset = offsetRef.current;
    const abs = Math.abs(offset);
    const side: SwipeSide = offset > 0 ? "right" : "left";
    // A fast swipe: the finger still moving quickly toward that side on release.
    const flick = Math.sign(velocity.current.v) === Math.sign(offset)
      && Math.abs(velocity.current.v) >= SWIPE_FLICK_SPEED
      && abs >= began.width * SWIPE_FLICK_SHARE;
    if (canGo(offset) && (abs >= began.width * SWIPE_FULL_SHARE || flick)) {
      // Long swipe: slide the row out and fire. If the action is called off
      // (a confirmation said no) the row comes back.
      setOffsetX(offset > 0 ? began.width : -began.width);
      setOpen(null);
      onCommit(side);
      comeBack();
    } else if (canGo(offset) && abs >= SWIPE_REVEAL_DISTANCE) {
      setOffsetX(offset > 0 ? SWIPE_OPEN_OFFSET : -SWIPE_OPEN_OFFSET);
      setOpen(side);
      if (closeOpenRow && closeOpenRow !== closeRef.current) closeOpenRow();
      closeOpenRow = closeRef.current;
    } else {
      close();
    }
    reset();
  }, [canGo, onCommit, reset, open, close, setOffsetX, comeBack, callOff]);

  const commitOpen = useCallback(() => {
    if (!open) return;
    const side = open;
    setOffsetX(side === "right" ? widthRef.current : -widthRef.current);
    setOpen(null);
    if (closeOpenRow === closeRef.current) closeOpenRow = null;
    onCommit(side);
    comeBack();
  }, [open, onCommit, setOffsetX, comeBack]);

  const consumeTap = useCallback(() => {
    if (justSwiped.current) {
      justSwiped.current = false;
      return true;
    }
    return false;
  }, []);

  return {
    swipeHandlers: {
      onTouchStart,
      onTouchMove,
      onTouchEnd,
      onTouchCancel: () => { callOff(); multiTouch.current = false; },
    },
    offsetX,
    side: offsetX === 0 ? null : offsetX > 0 ? "right" : "left",
    willCommit: canGo(offsetX) && Math.abs(offsetX) >= widthRef.current * SWIPE_FULL_SHARE,
    dragging,
    open,
    commitOpen,
    close,
    consumeTap,
  };
}
