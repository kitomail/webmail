"use client";

import { useEffect } from "react";
import { KITO_PHONE_QUERY } from "@/hooks/use-kito-phone";
// Loaded with the app itself, so its listener for Back is the first one (r8h).
import "@/lib/kito-steps";

/**
 * kitomail (r6i, 19.12.2026, phone): a sheet closes when it is pulled down. Menu sheets and
 * the sheets of events and contacts (view and form) follow the finger; let go past a third of
 * their height, or flicked, they slide away and close through their own X / Cancel, so an
 * unsaved form still asks "Discard changes?". Short of that they spring back.
 *
 * The sheet can be taken anywhere once its content is scrolled to the top, by its head always.
 * Sub-pages (the head has a back arrow) do not close this way, nor does anything while the
 * keyboard is up or a field is touched.
 *
 * The dimming behind follows the sheet: it is fully gone at 60 % of the way. This only says how
 * far (`--k-scrim-p`, 1 = full, 0 = none), how fast (`--k-scrim-t`) and on which curve
 * (`--k-scrim-k`); kitomail.css draws the dimming from these.
 *
 * r6k (20.12.2026): the sheet's height is read once when the pull is taken, not on every
 * frame (Android laid the page out anew each time); a move the browser already scrolls with
 * (not cancelable) stays the browser's, so Chrome no longer warns about ignored cancels.
 */

/** Pulled further than this share of its height, the sheet closes on release. */
export const KITO_SWIPE_SHARE = 0.33;
/** A release faster than this (px per ms) closes it too, after at least KITO_SWIPE_MIN_FLICK px. */
export const KITO_SWIPE_FLICK = 0.6;
export const KITO_SWIPE_MIN_FLICK = 40;
/** Travel before a touch counts as a pull (px). */
export const KITO_SWIPE_SLOP = 8;
/** Spring back (ms). */
export const KITO_SWIPE_BACK_MS = 260;
/** Sliding away takes the finger's speed, within these bounds (ms). */
export const KITO_SWIPE_AWAY_MIN_MS = 140;
export const KITO_SWIPE_AWAY_MAX_MS = 240;
/** Share of the way at which the dimming is gone. */
export const KITO_SWIPE_SCRIM_SHARE = 0.6;
export const KITO_SWIPE_CURVE = "cubic-bezier(.22,.8,.32,1)";

const SHEET = '[role="menu"][data-kito-sheet], [data-kito-dialog-sheet]';
const FIELD = 'input, textarea, select, [contenteditable="true"]';
const TYPING = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select';

/** The X or Cancel in the sheet's head - the way it closes; null when it has none. */
export function kitoSheetCloser(sheet: Element): HTMLElement | null {
  const head = sheet.querySelector("[data-kito-sheet-head]");
  if (!head) return null;
  return head.querySelector<HTMLElement>("[data-kito-sheet-close]") ?? head.querySelector<HTMLElement>("[data-kito-sheet-cancel]");
}

/** Whether a sub-page is showing: its head leads back instead of closing. */
export function kitoSheetIsSubPage(sheet: Element): boolean {
  return !!sheet.querySelector("[data-kito-sheet-head] [data-kito-sheet-back]");
}

/** Whether someone is typing: the keyboard is up or a text field has the focus. */
export function kitoSheetTyping(doc: Document): boolean {
  if (doc.documentElement.hasAttribute("data-kito-kb")) return true;
  const active = doc.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  return active.matches(TYPING) || active.isContentEditable;
}

/** The sheet a touch on `target` may pull, or null. */
export function kitoSwipeSheet(target: EventTarget | null, doc: Document): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const sheet = target.closest<HTMLElement>(SHEET);
  if (!sheet || kitoSheetIsSubPage(sheet) || !kitoSheetCloser(sheet) || kitoSheetTyping(doc)) return null;
  if (!target.closest("[data-kito-sheet-head]") && target.closest(FIELD)) return null;
  return sheet;
}

/** The scrolling box between `target` and the sheet, if any. */
export function kitoSwipeScroller(target: Element, sheet: Element): HTMLElement | null {
  for (let node: Element | null = target; node && node !== sheet; node = node.parentElement) {
    if (!(node instanceof HTMLElement)) continue;
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && node.scrollHeight > node.clientHeight + 1) return node;
  }
  return null;
}

/** Whether a release at `pulled` px, `speed` px/ms, closes a sheet `height` px tall. */
export function kitoSwipeCloses(pulled: number, height: number, speed: number): boolean {
  return pulled > height * KITO_SWIPE_SHARE || (speed > KITO_SWIPE_FLICK && pulled > KITO_SWIPE_MIN_FLICK);
}

/** How long the sheet takes for the `rest` px still to go at the finger's `speed` (ms). */
export function kitoSwipeAwayMs(rest: number, speed: number): number {
  const ms = rest / Math.max(speed, 1.2);
  return Math.round(Math.max(KITO_SWIPE_AWAY_MIN_MS, Math.min(KITO_SWIPE_AWAY_MAX_MS, ms)));
}

/** How much dimming is left with the sheet `pulled` px down (1 full, 0 none). */
export function kitoSwipeScrim(pulled: number, height: number): number {
  if (height <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - pulled / (height * KITO_SWIPE_SCRIM_SHARE)));
}

/** The dimming that belongs to the sheet: beside it (menus) or around it (dialogs). */
export function kitoSwipeBackdrop(sheet: HTMLElement): HTMLElement | null {
  const before = sheet.previousElementSibling;
  if (before instanceof HTMLElement && before.hasAttribute("data-kito-sheet-backdrop")) return before;
  const parent = sheet.parentElement;
  return parent && parent.hasAttribute("data-kito-sheet-backdrop") ? parent : null;
}

// `height` is measured once when a pull is taken (r6k): reading it while the sheet
// moves made the browser lay the page out again on every frame.
function place(sheet: HTMLElement, y: number, ms: number, height: number) {
  const timing = `${ms}ms ${KITO_SWIPE_CURVE}`;
  sheet.style.setProperty("transition", ms ? `transform ${timing}` : "none", "important");
  sheet.style.setProperty("transform", `translateY(${y}px)`, "important");
  const backdrop = kitoSwipeBackdrop(sheet);
  if (!backdrop) return;
  const scrimMs = ms ? Math.round(ms * (y > 0 ? KITO_SWIPE_SCRIM_SHARE : 1)) : 0;
  backdrop.style.setProperty("--k-scrim-t", `${scrimMs}ms`);
  backdrop.style.setProperty("--k-scrim-k", KITO_SWIPE_CURVE);
  backdrop.style.setProperty("--k-scrim-p", kitoSwipeScrim(y, height).toFixed(3));
}

function release(sheet: HTMLElement) {
  for (const key of ["transition", "transform", "will-change"]) sheet.style.removeProperty(key);
  const backdrop = kitoSwipeBackdrop(sheet);
  if (backdrop) for (const key of ["--k-scrim-t", "--k-scrim-k", "--k-scrim-p"]) backdrop.style.removeProperty(key);
}

interface Pull {
  sheet: HTMLElement;
  scroller: HTMLElement | null;
  x0: number;
  y0: number;
  pulled: number;
  height: number;
  owned: boolean;
  off: boolean;
  lastY: number;
  lastT: number;
  speed: number;
}

export function KitoSheetSwipe() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const phone = window.matchMedia(KITO_PHONE_QUERY);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      timers.add(id);
    };
    let pull: Pull | null = null;
    let frame = 0;
    let swallowClickUntil = 0;

    const onStart = (event: TouchEvent) => {
      pull = null;
      if (!phone.matches || event.touches.length !== 1) return;
      const sheet = kitoSwipeSheet(event.target, document);
      if (!sheet) return;
      const target = event.target as Element;
      const inHead = !!target.closest("[data-kito-sheet-head]");
      const touch = event.touches[0];
      pull = {
        sheet,
        scroller: inHead ? null : kitoSwipeScroller(target, sheet),
        x0: touch.clientX,
        y0: touch.clientY,
        pulled: 0,
        height: 0,
        owned: false,
        off: false,
        lastY: 0,
        lastT: 0,
        speed: 0,
      };
    };

    const onMove = (event: TouchEvent) => {
      const p = pull;
      if (!p || p.off) return;
      const touch = event.touches[0];
      if (!touch) return;
      let dy = touch.clientY - p.y0;
      const dx = touch.clientX - p.x0;
      if (!p.owned) {
        if (Math.abs(dy) < KITO_SWIPE_SLOP && Math.abs(dx) < KITO_SWIPE_SLOP) return;
        // A move the browser already scrolls with (not cancelable) stays the browser's.
        if (Math.abs(dx) > Math.abs(dy) || dy < 0 || (p.scroller && p.scroller.scrollTop > 0) || !event.cancelable) {
          p.off = true;
          return;
        }
        p.owned = true;
        p.y0 = touch.clientY;
        dy = 0;
        p.height = p.sheet.offsetHeight;
        p.sheet.style.setProperty("will-change", "transform");
      }
      // The pull is ours: no scrolling, and the page's own pull-to-refresh must not see it.
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      const now = Date.now();
      p.pulled = Math.max(0, dy);
      p.speed = p.lastT ? (p.pulled - p.lastY) / Math.max(1, now - p.lastT) : 0;
      p.lastY = p.pulled;
      p.lastT = now;
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (pull === p && p.owned) place(p.sheet, p.pulled, 0, p.height);
        });
      }
    };

    const onEnd = () => {
      const p = pull;
      pull = null;
      if (!p || !p.owned) return;
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      swallowClickUntil = Date.now() + 400;
      const sheet = p.sheet;
      const height = p.height;
      const speed = Date.now() - p.lastT > 80 ? 0 : Math.max(0, p.speed);
      const still = calm.matches;
      if (!kitoSwipeCloses(p.pulled, height, speed)) {
        place(sheet, 0, still ? 0 : KITO_SWIPE_BACK_MS, height);
        later(() => release(sheet), KITO_SWIPE_BACK_MS + 30);
        return;
      }
      const closer = kitoSheetCloser(sheet);
      const ms = still ? 0 : kitoSwipeAwayMs(height - p.pulled, speed);
      place(sheet, height, ms, height);
      later(() => {
        swallowClickUntil = 0;
        closer?.click();
        // Still there after a while (the form asks "Discard changes?"): back up.
        later(() => {
          if (!sheet.isConnected || sheet.closest("[data-closing]")) return;
          place(sheet, 0, still ? 0 : KITO_SWIPE_BACK_MS, height);
          later(() => { if (sheet.isConnected) release(sheet); }, KITO_SWIPE_BACK_MS + 30);
        }, 400);
      }, ms);
    };

    const onCancel = () => {
      const p = pull;
      pull = null;
      if (!p || !p.owned) return;
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      place(p.sheet, 0, calm.matches ? 0 : KITO_SWIPE_BACK_MS, p.height);
      later(() => release(p.sheet), KITO_SWIPE_BACK_MS + 30);
    };

    // The tap that ends a pull is not a tap on the row under the finger.
    const onClick = (event: MouseEvent) => {
      if (Date.now() > swallowClickUntil) return;
      if (!(event.target instanceof Element) || !event.target.closest(SHEET)) return;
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
