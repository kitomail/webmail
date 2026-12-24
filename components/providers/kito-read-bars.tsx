"use client";

import { useEffect } from "react";
import { KITO_PHONE_QUERY } from "@/hooks/use-kito-phone";
import { KITO_LINE_MOVING } from "@/lib/kito-line-snap";
import { MIZU_NAV_PINNED_EVENT, readMizuNavPinned } from "@/hooks/use-mizu-nav-pinned";
import {
  KITO_HEAD_GAP,
  KITO_HEAD_TOP,
  KITO_OWN_SCROLL,
  KITO_TURN_SETTLE_MS,
  kitoHeadNext,
  kitoScrollRange,
  watchKitoList,
} from "@/components/providers/kito-head-auto-hide";

/**
 * kitomail (r7b, 22.12.2026, phone, Mizu): the floating bar of an open message and the one
 * of the composer give the text its room, by the rules of the head pill: scrolling down they
 * slide out at the bottom, scrolling up they come back, at the top they always show. They
 * stay while text is marked, while one of their menus is open, when there is hardly
 * anything to scroll, and with "Always show navigation" on (use-mizu-nav-pinned.ts).
 *
 * r7f (22.12.2026): after a turn of the phone they show, and the page finding its place
 * again does not send them away.
 *
 * r7s (24.12.2026): the navigation below an open contact does the same as the contact scrolls;
 * there is no head pill on screen for it to follow.
 *
 * r7w (24.12.2026): the last few pixels a message's line is drawn to the head's line by
 * itself (lib/kito-line-snap.ts) are no scrolling: the bar keeps its state.
 *
 * This only marks the bar (`data-kito-bar-away`); kitomail.css (1z-z189) moves it.
 */

export const KITO_BAR_AWAY = "data-kito-bar-away";

const READER_BAR = '[data-viewer-top-toolbar="column"] [data-reader-toolbar-end]';
const onScreen = (el: Element) => el.getClientRects().length > 0;

/** The bar that goes with what is being scrolled: the open message's, the open contact's or the composer's; else none. */
export function kitoBarFor(list: HTMLElement): HTMLElement | null {
  if (list.hasAttribute("data-kito-cv-page")) {
    const nav = document.querySelector<HTMLElement>("nav[data-mobile-navigation]");
    return nav && onScreen(nav) ? nav : null;
  }
  if (list.hasAttribute("data-reader-scroll")) {
    return [...document.querySelectorAll<HTMLElement>(READER_BAR)].find(onScreen) ?? null;
  }
  const composer = list.closest('[data-testid="email-composer"]');
  // Only the page of the letter itself, not the recipients or a wide table in it.
  const writing = composer?.querySelector("[data-composer-writing]");
  if (!composer || !writing || !list.contains(writing)) return null;
  const bar = composer.querySelector<HTMLElement>("[data-composer-footer]:not([data-mv-compose-footer])");
  return bar && onScreen(bar) ? bar : null;
}

/** The documents of the HTML messages in `list` (each in a frame of its own). */
export function kitoFrames(list: HTMLElement): Document[] {
  return [...list.querySelectorAll("iframe")].flatMap((frame) => {
    try {
      return frame.contentDocument ? [frame.contentDocument] : [];
    } catch {
      return [];
    }
  });
}

/** Whether text in `list` is marked, in the page or in an HTML message. */
export function kitoTextMarked(list: HTMLElement): boolean {
  const own = document.getSelection();
  if (own && !own.isCollapsed && own.rangeCount > 0 && list.contains(own.getRangeAt(0).commonAncestorContainer)) return true;
  return kitoFrames(list).some((doc) => {
    const marked = doc.getSelection();
    return !!marked && !marked.isCollapsed && marked.rangeCount > 0;
  });
}

/** Starts watching; returns how to stop. */
export function watchKitoReadBars(): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const phone = window.matchMedia(KITO_PHONE_QUERY);
  const tops = new WeakMap<EventTarget, number>();
  let state = { run: 0, away: false };
  let bar: HTMLElement | null = null;
  let stop: (() => void) | null = null;
  let pinned = readMizuNavPinned();
  let settleUntil = 0;

  const bring = () => {
    state = { run: 0, away: false };
    stop?.();
    stop = null;
    bar?.removeAttribute(KITO_BAR_AWAY);
  };

  const send = (list: HTMLElement) => {
    if (!bar || bar.hasAttribute(KITO_BAR_AWAY)) return;
    const away = bar;
    away.setAttribute(KITO_BAR_AWAY, "");
    const onMarked = () => { if (kitoTextMarked(list)) bring(); };
    const docs = [document, ...kitoFrames(list)];
    for (const doc of docs) doc.addEventListener("selectionchange", onMarked);
    const unwatch = watchKitoList(list, () => {
      if (!list.isConnected || kitoScrollRange(list) < away.offsetHeight + KITO_HEAD_GAP) bring();
    });
    // The bar taken off the screen (the keyboard, back to the list): it is there again after.
    const hidden = typeof ResizeObserver === "function"
      ? new ResizeObserver(() => { if (!onScreen(away)) bring(); })
      : null;
    hidden?.observe(away);
    stop = () => {
      for (const doc of docs) doc.removeEventListener("selectionchange", onMarked);
      unwatch();
      hidden?.disconnect();
    };
  };

  const onScroll = (event: Event) => {
    const list = event.target;
    if (!(list instanceof HTMLElement) || list.closest(KITO_OWN_SCROLL)) return;
    if (!phone.matches || document.body?.getAttribute("data-theme-skin") !== "mizu") {
      if (bar) bring();
      return;
    }
    const next = kitoBarFor(list);
    if (!next) return;
    if (next !== bar) {
      bring();
      bar = next;
    }
    const max = kitoScrollRange(list);
    const top = Math.min(Math.max(list.scrollTop, 0), max);
    const delta = top - (tops.get(list) ?? top);
    tops.set(list, top);
    if (
      pinned || top < KITO_HEAD_TOP || max < next.offsetHeight + KITO_HEAD_GAP
      || next.querySelector('[aria-expanded="true"]') || kitoTextMarked(list)
    ) {
      bring();
      return;
    }
    if (performance.now() < settleUntil || list.hasAttribute(KITO_LINE_MOVING)) return;
    const was = state.away;
    state = kitoHeadNext(state, top, delta);
    if (state.away) send(list);
    else if (was) {
      const { run } = state;
      bring();
      state = { run, away: false };
    }
  };

  const onPinned = () => {
    pinned = readMizuNavPinned();
    if (pinned) bring();
  };

  const onTurn = () => {
    settleUntil = performance.now() + KITO_TURN_SETTLE_MS;
    bring();
  };

  phone.addEventListener?.("change", onTurn);
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  window.addEventListener(MIZU_NAV_PINNED_EVENT, onPinned);
  window.addEventListener("storage", onPinned);
  return () => {
    phone.removeEventListener?.("change", onTurn);
    document.removeEventListener("scroll", onScroll, { capture: true });
    window.removeEventListener(MIZU_NAV_PINNED_EVENT, onPinned);
    window.removeEventListener("storage", onPinned);
    bring();
  };
}

export function KitoReadBars() {
  useEffect(() => watchKitoReadBars(), []);
  return null;
}
