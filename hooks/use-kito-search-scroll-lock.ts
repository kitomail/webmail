"use client";

import { useEffect } from "react";

/**
 * kitomail (10.12.2026): while the phone search page is open, the page
 * itself must not move. iOS scrolls the whole document under an open keyboard
 * and fixed elements travel with it, so instead of chasing that scroll we stop
 * it: every touch drag is cancelled unless it scrolls the suggestions list,
 * and that list only while it still has room in the drag direction (so the
 * drag never chains on to the document). Marks `<html data-kito-search-open>`
 * for the stylesheet.
 */
export function useKitoSearchScrollLock(active: boolean, scroller: HTMLElement | null): void {
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    const root = document.documentElement;
    root.setAttribute("data-kito-search-open", "");

    let lastY = 0;
    const onStart = (event: TouchEvent) => {
      lastY = event.touches[0]?.clientY ?? 0;
    };
    const onMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY ?? lastY;
      const dy = y - lastY;
      lastY = y;
      const target = event.target instanceof Node ? event.target : null;
      if (scroller && target && scroller.contains(target)) {
        const canScroll = scroller.scrollHeight > scroller.clientHeight + 1;
        const atTop = scroller.scrollTop <= 0;
        const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
        if (canScroll && !(dy > 0 && atTop) && !(dy < 0 && atBottom)) return;
      }
      if (event.cancelable) event.preventDefault();
    };

    document.addEventListener("touchstart", onStart, { passive: true, capture: true });
    document.addEventListener("touchmove", onMove, { passive: false, capture: true });
    return () => {
      document.removeEventListener("touchstart", onStart, { capture: true });
      document.removeEventListener("touchmove", onMove, { capture: true });
      root.removeAttribute("data-kito-search-open");
    };
  }, [active, scroller]);
}
