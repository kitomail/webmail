"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Lines are drawn this far around the screen (px), and anew once less than this is left. */
const AHEAD = 1600;
const MARGIN = 400;

/**
 * Whether the view is put away as a whole while it is open (printing does that). It has no height
 * then and says it is scrolled to its start: its place must not be read from it.
 */
export function isKitoCalOut(view: HTMLElement): boolean {
  return view.clientHeight === 0;
}

/**
 * kitomail (r8d, 26.12.2026): which part of a list with known heights is to be drawn, from and to
 * (px from its start). It follows the scrolling of `list` in large steps.
 */
export function useKitoCalNear(list: RefObject<HTMLElement | null>): [number, number] {
  const [drawn, setDrawn] = useState<[number, number]>([-AHEAD, 2 * AHEAD]);
  const now = useRef(drawn);
  useLayoutEffect(() => {
    now.current = drawn;
  }, [drawn]);
  const read = useCallback(() => {
    const el = list.current;
    if (!el) return;
    const top = el.scrollTop;
    const bottom = top + el.clientHeight;
    const [from, to] = now.current;
    if (from > top - MARGIN || to < bottom + MARGIN) setDrawn([top - AHEAD, bottom + AHEAD]);
  }, [list]);
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let frame: number | null = null;
    const onScroll = () => {
      frame ??= requestAnimationFrame(() => {
        frame = null;
        read();
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [list, read]);
  return drawn;
}
