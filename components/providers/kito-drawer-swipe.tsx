"use client";

import { useEffect } from "react";
import { KITO_PHONE_QUERY } from "@/hooks/use-kito-phone";
import {
  KITO_SWIPE_BACK_MS,
  KITO_SWIPE_CURVE,
  KITO_SWIPE_SLOP,
  kitoSheetTyping,
  kitoSwipeAwayMs,
  kitoSwipeCloses,
} from "@/components/providers/kito-sheet-swipe";

/**
 * kitomail (r6n, 20.12.2026, phone): the sidebar closes when it is swiped towards its edge (to
 * the left, to the right in RTL), on the sidebar itself or on the dimming beside it (variant B).
 * It follows the finger; let go past a third of its width, or flicked, it slides out at the
 * finger's speed and closes the way a tap on the dimming closes it, so Bulwark's own logic stays
 * (focus back to the menu button). Short of that it springs back. The dimming fades with the way.
 *
 * r6o (20.12.2026): the status bar element that goes with the dimming (kito-status-strip) stays
 * fully grey while the sidebar is swiped and goes only when it closes - iOS keeps the status bar
 * grey until then, and a fading element showed as a lighter band under it (variant A).
 *
 * The direction is settled after a few pixels: a mostly vertical move stays the folder list's
 * scrolling, a move away from the edge is not taken, nor is anything while someone is typing or
 * on a field. The same rules and timings as pulling a sheet down (r6i): kito-sheet-swipe.
 * With reduced motion it closes or goes back without sliding.
 */

/** The open sidebar on the page (Mail's and EdgeDrawer's), and the dimming beside it. */
const PANEL = "[data-window-drawer]:not([inert])";
const SCRIM = "[data-drawer-scrim]";
const FIELD = 'input, textarea, select, [contenteditable="true"]';

export interface KitoDrawerTarget {
  panel: HTMLElement;
  scrim: HTMLElement;
}

/** The open sidebar and its dimming a touch on `target` may swipe shut, or null. */
export function kitoDrawerTarget(target: EventTarget | null, doc: Document): KitoDrawerTarget | null {
  if (!(target instanceof Element)) return null;
  const scrim = doc.querySelector<HTMLElement>(SCRIM);
  const panel = doc.querySelector<HTMLElement>(PANEL);
  if (!scrim || !panel || kitoSheetTyping(doc)) return null;
  if (target !== scrim && !panel.contains(target)) return null;
  if (target.closest(FIELD)) return null;
  return { panel, scrim };
}

/** -1 when the sidebar sits at the left edge and closes to the left, 1 in RTL. */
export function kitoDrawerSide(panel: Element): -1 | 1 {
  return getComputedStyle(panel).direction === "rtl" ? 1 : -1;
}

/** How much dimming is left with the sidebar `pulled` px towards its edge (1 full, 0 none). */
export function kitoDrawerScrim(pulled: number, width: number): number {
  if (width <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - pulled / width));
}

function place(t: KitoDrawerTarget, side: -1 | 1, pulled: number, ms: number, width: number) {
  const timing = ms ? `${ms}ms ${KITO_SWIPE_CURVE}` : "";
  // Tailwind 4 moves the drawer with `translate`, so the finger does too.
  t.panel.style.setProperty("transition", ms ? `translate ${timing}` : "none", "important");
  t.panel.style.setProperty("translate", `${side * pulled}px 0`, "important");
  t.scrim.style.setProperty("transition", ms ? `opacity ${timing}` : "none", "important");
  t.scrim.style.setProperty("opacity", kitoDrawerScrim(pulled, width).toFixed(3), "important");
}

function release(t: KitoDrawerTarget) {
  for (const key of ["transition", "translate", "will-change"]) t.panel.style.removeProperty(key);
  t.scrim.style.removeProperty("transition");
  t.scrim.style.removeProperty("opacity");
}

interface Swipe extends KitoDrawerTarget {
  side: -1 | 1;
  x0: number;
  y0: number;
  pulled: number;
  width: number;
  owned: boolean;
  off: boolean;
  lastX: number;
  lastT: number;
  speed: number;
}

export function KitoDrawerSwipe() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const phone = window.matchMedia(KITO_PHONE_QUERY);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
    };
    let swipe: Swipe | null = null;
    let frame = 0;
    let swallowClickUntil = 0;

    const onStart = (event: TouchEvent) => {
      swipe = null;
      if (!phone.matches || event.touches.length !== 1) return;
      const target = kitoDrawerTarget(event.target, document);
      if (!target) return;
      const touch = event.touches[0];
      swipe = {
        ...target,
        side: kitoDrawerSide(target.panel),
        x0: touch.clientX,
        y0: touch.clientY,
        pulled: 0,
        width: 0,
        owned: false,
        off: false,
        lastX: 0,
        lastT: 0,
        speed: 0,
      };
    };

    const onMove = (event: TouchEvent) => {
      const s = swipe;
      if (!s || s.off) return;
      const touch = event.touches[0];
      if (!touch) return;
      let dx = touch.clientX - s.x0;
      const dy = touch.clientY - s.y0;
      if (!s.owned) {
        if (Math.abs(dx) < KITO_SWIPE_SLOP && Math.abs(dy) < KITO_SWIPE_SLOP) return;
        // Mostly vertical (the list scrolls), away from the edge, or already the browser's: not ours.
        if (Math.abs(dy) >= Math.abs(dx) || Math.sign(dx) !== s.side || !event.cancelable) {
          s.off = true;
          return;
        }
        s.owned = true;
        s.x0 = touch.clientX;
        dx = 0;
        s.width = s.panel.offsetWidth;
        s.panel.style.setProperty("will-change", "translate");
      }
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      const now = Date.now();
      s.pulled = Math.max(0, Math.min(s.width, dx * s.side));
      s.speed = s.lastT ? (s.pulled - s.lastX) / Math.max(1, now - s.lastT) : 0;
      s.lastX = s.pulled;
      s.lastT = now;
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (swipe === s && s.owned) place(s, s.side, s.pulled, 0, s.width);
        });
      }
    };

    const back = (s: Swipe) => {
      place(s, s.side, 0, calm.matches ? 0 : KITO_SWIPE_BACK_MS, s.width);
      later(() => release(s), KITO_SWIPE_BACK_MS + 30);
    };

    const onEnd = () => {
      const s = swipe;
      swipe = null;
      if (!s || !s.owned) return;
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      swallowClickUntil = Date.now() + 400;
      const speed = Date.now() - s.lastT > 80 ? 0 : Math.max(0, s.speed);
      if (!kitoSwipeCloses(s.pulled, s.width, speed)) {
        back(s);
        return;
      }
      const ms = calm.matches ? 0 : kitoSwipeAwayMs(s.width - s.pulled, speed);
      place(s, s.side, s.width, ms, s.width);
      later(() => {
        swallowClickUntil = 0;
        // Closes as a tap on the dimming does; React has the drawer shut by the next frame.
        s.scrim.click();
        later(() => {
          if (s.panel.isConnected && !s.panel.hasAttribute("inert") && s.scrim.isConnected) back(s);
          else release(s);
        }, 60);
      }, ms);
    };

    const onCancel = () => {
      const s = swipe;
      swipe = null;
      if (!s || !s.owned) return;
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      back(s);
    };

    // The tap that ends a swipe is not a tap on the folder or the dimming under the finger.
    const onClick = (event: MouseEvent) => {
      if (Date.now() > swallowClickUntil) return;
      if (!(event.target instanceof Element) || !event.target.closest(`${PANEL}, ${SCRIM}`)) return;
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener("touchstart", onStart, { capture: true, passive: true });
    document.addEventListener("touchmove", onMove, { capture: true, passive: false });
    document.addEventListener("touchend", onEnd, { capture: true });
    document.addEventListener("touchcancel", onCancel, { capture: true });
    document.addEventListener("click", onClick, { capture: true });
    return () => {
      document.removeEventListener("touchstart", onStart, { capture: true });
      document.removeEventListener("touchmove", onMove, { capture: true });
      document.removeEventListener("touchend", onEnd, { capture: true });
      document.removeEventListener("touchcancel", onCancel, { capture: true });
      document.removeEventListener("click", onClick, { capture: true });
      if (frame) cancelAnimationFrame(frame);
      for (const id of timers) clearTimeout(id);
      timers.clear();
    };
  }, []);

  return null;
}
