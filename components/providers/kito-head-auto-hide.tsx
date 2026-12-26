"use client";

import { useEffect } from "react";
import { KITO_PHONE_QUERY } from "@/hooks/use-kito-phone";
import { MIZU_HEAD_PINNED_EVENT, readMizuHeadPinned } from "@/hooks/use-mizu-head-pinned";

/**
 * kitomail (r6g, 19.12.2026, phone, Mizu): the head pill gives the list its room. Scrolling
 * down slides it up out of sight, scrolling up brings it straight back; at the top of a list
 * it always shows. Mail, Contacts, Files, the settings list (r6j, 20.12.2026) and the calendar
 * (r7z, 26.12.2026).
 *
 * This only marks the pill (`data-kito-head-away`) and says how far it has to go
 * (`--kito-head-away`); kitomail.css moves it, with the timings set there (--mz-kopf-*).
 *
 * r6k (20.12.2026): the pill's way out is measured from where it rests, not from where a
 * running slide has it, so it always leaves the screen whole instead of sticking half under
 * the status bar.
 *
 * r6l (20.12.2026): the pill keeps its state while its list is hidden (a message open on the
 * phone): away stays away, there stays there, also on the way back. Scrolling the message
 * moves no pill, nor does the list finding its place again just after (KITO_HEAD_SETTLE_MS).
 * Only another page's pill on screen starts in place. (r6k's rule that only a finger moves
 * the pill is gone: with it the pill answered swipes unevenly on the phones, 20.12.2026.)
 *
 * r6m (20.12.2026): "Always show search bar" (Settings > Appearance, this device only,
 * hooks/use-mizu-head-pinned.ts) keeps the pill in place like typing in it does; turned
 * on while the pill is away, it comes back at once.
 *
 * r7b (22.12.2026): the floating navigation, Compose and "+" go and come back with the pill:
 * <body> carries `data-kito-foot-away` while the pill on screen is away, and kitomail.css
 * (1z-z189) moves them. Behind an open message or a contact the pill is hidden, not on
 * screen: the bars there stay. A list that gets too short to scroll while the pill is away
 * (mails deleted) brings everything back by itself, there is no scrolling left to do it.
 *
 * r7f (22.12.2026): turning the phone on its side and back keeps the state too. On its side
 * the wider layout has no pill; back upright the page makes a new one, and the list finding
 * its place again counted as scrolling: pill and bars stood there for a moment and slid
 * away. Now what was away is away from the start, without a slide, and the list settling
 * after the turn moves nothing (KITO_TURN_SETTLE_MS).
 *
 * r7g (22.12.2026): the two switches count each for its own part. "Always show search bar"
 * holds the pill alone; navigation, Compose and "+" still go and come back with the
 * scrolling. "Always show navigation" holds the bars at the bottom alone (kitomail.css).
 *
 * r7z (26.12.2026): the calendar too (components/kitomail/calendar). Its head marks itself with
 * `data-kito-kal-weg` while its pill is away, so that kitomail.css moves the row below the pill
 * and makes it glass. Another view and Today bring everything back (kitoHeadRest): the view's own
 * way to a day or hour is no scrolling of the user's. The calendar's head of the other design
 * ([data-kito-cal-head]) keeps its pill in place.
 *
 * r8b (26.12.2026): the calendar's open search is marked `data-kito-kal-sucht`, with or without results.
 *
 * r8a (26.12.2026): the month comes back from one of its days the way it was left, with the bars
 * away if they were (kitoHeadAway), without a slide.
 */

/** How far a list must scroll one way before the pill goes or comes back (px). */
export const KITO_HEAD_THRESHOLD = 6;
/** Within this distance of a list's top the pill always shows (px). */
export const KITO_HEAD_TOP = 10;
/** The gap the pill keeps above the screen's edge when it is away (px). */
export const KITO_HEAD_GAP = 12;
/** Back from a message, the list's scrolling within this time is it finding its place (ms). */
export const KITO_HEAD_SETTLE_MS = 500;
/** After a turn of the phone, the list's scrolling within this time is it finding its place (ms). */
export const KITO_TURN_SETTLE_MS = 800;
/** How long to look for the pill the page makes anew after a turn (ms). */
export const KITO_TURN_LOOK_MS = 3000;
/** How long a list's size must rest before it is asked whether it still scrolls (ms). */
export const KITO_LIST_REST_MS = 150;
/** On the calendar's head while its pill is away. */
export const KITO_CAL_AWAY = "data-kito-kal-weg";
const KITO_CAL_HEAD = "[data-kito-kal-kopf]";
const KITO_HEAD_REST_EVENT = "kito-head-rest";
const KITO_HEAD_AWAY_EVENT = "kito-head-away";
/** On <body> while the list on screen is scrolled down: the bars at the bottom are away. */
export const KITO_FOOT_AWAY = "data-kito-foot-away";

const PILLS = "header[data-mobile-mail-header], [data-kito-files-head], [data-kito-settings-head]";
/** Scrolling inside these moves no pill. */
export const KITO_OWN_SCROLL = '[role="dialog"], [role="menu"], [data-kito-dialog-sheet], [data-kito-action-sheet]';

/** Brings the pill and the bars back; the scrolling just after is the page's own and moves nothing. */
export function kitoHeadRest(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(KITO_HEAD_REST_EVENT));
}

/** The pill and the bars are away for `list` at once, without a slide: a list that is back the way it was left. */
export function kitoHeadAway(list: HTMLElement): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(KITO_HEAD_AWAY_EVENT, { detail: list }));
}

/** The head pill on screen now; none in a calendar whose pill stays ([data-kito-cal-head]). */
export function kitoHeadPill(root: ParentNode): HTMLElement | null {
  const pills = root.querySelectorAll<HTMLElement>(PILLS);
  for (const pill of pills) {
    if (pill.closest("[data-kito-cal-head]")) continue;
    if (pill.getClientRects().length > 0) return pill;
  }
  return null;
}

/** The pill of the page at hand, also while it is hidden behind an open message; none in a calendar whose pill stays. */
export function kitoHeadPillAny(root: ParentNode): HTMLElement | null {
  const visible = kitoHeadPill(root);
  if (visible) return visible;
  return [...root.querySelectorAll<HTMLElement>(PILLS)].find((pill) => !pill.closest("[data-kito-cal-head]")) ?? null;
}

const MOVES_ALONG = 'nav[data-mobile-navigation], [data-floating-compose], [data-kito-plus], button[data-kito-empty-fab], button[data-tour="create-event-button"], [data-kito-kal-gleitet]';

/** Runs `change` with the pill and the bars standing still: they are there or away at once, without a slide. */
export function withoutKitoSlide(pill: HTMLElement, change: () => void): void {
  const parts = [pill, ...document.querySelectorAll<HTMLElement>(MOVES_ALONG)];
  for (const part of parts) part.style.setProperty("transition", "none", "important");
  change();
  // Their new place counts before they may slide again.
  for (const part of parts) part.getBoundingClientRect();
  for (const part of parts) part.style.removeProperty("transition");
}

/**
 * Whether the pill has to stay: ticking rows (its selection head), searching, typing in it,
 * or one of its menus open.
 */
export function kitoHeadStays(pill: HTMLElement, active: Element | null): boolean {
  if (pill.hasAttribute("data-kito-select-head")) return true;
  if (pill.closest("[data-kito-search-page], [data-kito-kal-sucht]")) return true;
  if (active && pill.contains(active) && active.matches("input, textarea, [contenteditable='true']")) return true;
  return !!pill.querySelector('[aria-expanded="true"]');
}

/**
 * The next state after a list moved to `top` by `delta`: the distance run one way so far
 * (`run`) and whether the pill is away. A turn starts the count again.
 */
export function kitoHeadNext(state: { run: number; away: boolean }, top: number, delta: number): { run: number; away: boolean } {
  if (top < KITO_HEAD_TOP) return { run: 0, away: false };
  let run = (delta > 0 && state.run < 0) || (delta < 0 && state.run > 0) ? 0 : state.run;
  run += delta;
  if (run > KITO_HEAD_THRESHOLD) return { run, away: true };
  if (run < -KITO_HEAD_THRESHOLD) return { run, away: false };
  return { run, away: state.away };
}

/** The vertical shift of a computed `transform` ("none", matrix() or matrix3d()), in px. */
export function kitoTranslateY(transform: string | null | undefined): number {
  const m = /^matrix(3d)?\(([^)]*)\)$/.exec((transform ?? "").trim());
  if (!m) return 0;
  const v = m[2].split(",").map((n) => parseFloat(n));
  const y = m[1] ? v[13] : v[5];
  return Number.isFinite(y) ? y : 0;
}

/** How far a list can scroll (px). */
export function kitoScrollRange(list: HTMLElement): number {
  return Math.max(0, list.scrollHeight - list.clientHeight);
}

/**
 * Calls `onRest` once the size of `list` or of what is in it has changed and come to rest,
 * also when the list is taken off the page. Returns how to stop.
 */
export function watchKitoList(list: HTMLElement, onRest: () => void): () => void {
  if (typeof ResizeObserver !== "function") return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const observer = new ResizeObserver(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      // What the list holds may be new since (an empty folder's picture).
      for (const child of list.children) observer.observe(child);
      onRest();
    }, KITO_LIST_REST_MS);
  });
  observer.observe(list);
  for (const child of list.children) observer.observe(child);
  return () => {
    if (timer) clearTimeout(timer);
    observer.disconnect();
  };
}

/** Where the pill's lower edge is when it rests: its place now, less any slide under way. */
export function kitoHeadRestingBottom(pill: HTMLElement): number {
  const shift = typeof getComputedStyle === "function" ? kitoTranslateY(getComputedStyle(pill).transform) : 0;
  return pill.getBoundingClientRect().bottom - shift;
}

function show(pill: HTMLElement | null) {
  pill?.removeAttribute("data-kito-head-away");
  pill?.closest(KITO_CAL_HEAD)?.removeAttribute(KITO_CAL_AWAY);
}

function hide(pill: HTMLElement) {
  if (pill.hasAttribute("data-kito-head-away")) return;
  pill.style.setProperty("--kito-head-away", `${-Math.round(kitoHeadRestingBottom(pill) + KITO_HEAD_GAP)}px`);
  setAway(pill);
}

function setAway(pill: HTMLElement) {
  pill.setAttribute("data-kito-head-away", "");
  pill.closest(KITO_CAL_HEAD)?.setAttribute(KITO_CAL_AWAY, "");
}

export function KitoHeadAutoHide() {
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const phone = window.matchMedia(KITO_PHONE_QUERY);
    const tops = new WeakMap<EventTarget, number>();
    let state = { run: 0, away: false };
    let current: HTMLElement | null = null;
    // The current pill was hidden with its list (a message open over it); the list's
    // first scrolling after it shows again is the app putting it back, not the user.
    let wasHidden = false;
    let settleUntil = 0;
    const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
    let unwatchList: (() => void) | null = null;
    // Set while pill and bars are away: the list they made room for, and how far the pill
    // went ("" while it is held in place). Kept over a turn of the phone.
    let awayFor: { list: HTMLElement; shift: string } | null = null;
    let turned: { list: HTMLElement; shift: string } | null = null;
    let stopLooking: (() => void) | null = null;
    const place = () => {
      const pill = current;
      const away = !!awayFor && !!pill && pill.getClientRects().length > 0;
      document.body?.toggleAttribute(KITO_FOOT_AWAY, away);
    };
    /** The pill shows again after having been hidden with its list: what is away is so at once. */
    const placeBack = () => {
      if (current && awayFor && !document.body?.hasAttribute(KITO_FOOT_AWAY)) withoutKitoSlide(current, place);
      else place();
    };
    const bring = () => {
      unwatchList?.();
      unwatchList = null;
      awayFor = null;
      show(current);
      place();
    };
    const watchList = (list: HTMLElement) => {
      unwatchList?.();
      unwatchList = watchKitoList(list, () => {
        // Hidden with its list (a message open over it): both keep their state.
        if (!current || current.getClientRects().length === 0) return;
        if (list.isConnected && kitoScrollRange(list) >= kitoHeadRestingBottom(current) + KITO_HEAD_GAP) return;
        state = { run: 0, away: false };
        bring();
      });
    };
    // "Always show search bar": read once and on every change, not on every scroll.
    let pinned = readMizuHeadPinned();
    const send = (pill: HTMLElement, list: HTMLElement) => {
      if (!pinned) hide(pill);
      if (!awayFor) watchList(list);
      awayFor = { list, shift: pinned ? "" : pill.style.getPropertyValue("--kito-head-away") };
      place();
    };
    const onPinned = () => {
      pinned = readMizuHeadPinned();
      // The pill alone comes back; the bars at the bottom have their own switch.
      if (pinned) show(current);
    };

    const onRest = () => {
      state = { run: 0, away: false };
      settleUntil = now() + KITO_HEAD_SETTLE_MS;
      bring();
    };

    const onAway = (event: Event) => {
      const list = (event as CustomEvent).detail;
      if (!(list instanceof HTMLElement) || !phone.matches || document.body?.getAttribute("data-theme-skin") !== "mizu") return;
      const pill = kitoHeadPill(document);
      if (!pill || kitoHeadStays(pill, document.activeElement) || list.scrollTop < KITO_HEAD_TOP) return;
      if (pill !== current) {
        bring();
        if (current) hiddenWatch?.unobserve(current);
        current = pill;
        hiddenWatch?.observe(pill);
      }
      wasHidden = false;
      settleUntil = now() + KITO_HEAD_SETTLE_MS;
      state = { run: 0, away: true };
      withoutKitoSlide(pill, () => send(pill, list));
    };

    const hiddenWatch = typeof ResizeObserver === "function"
      ? new ResizeObserver((entries) => {
          for (const entry of entries) {
            if (entry.target === current && current.getClientRects().length === 0) wasHidden = true;
          }
          placeBack();
        })
      : null;

    // Upright again: the page's new pill takes over what the old one was.
    const takeOver = (pill: HTMLElement) => {
      const was = turned;
      turned = null;
      settleUntil = now() + KITO_TURN_SETTLE_MS;
      if (current && current !== pill) hiddenWatch?.unobserve(current);
      current = pill;
      hiddenWatch?.observe(pill);
      const onScreen = pill.getClientRects().length > 0;
      wasHidden = !onScreen;
      if (!was || !was.list.isConnected || kitoHeadStays(pill, document.activeElement)) return;
      // Another page came up meanwhile, or its list is at the top or too short now.
      if (onScreen !== was.list.getClientRects().length > 0) return;
      if (onScreen && was.list.scrollTop < KITO_HEAD_TOP) return;
      withoutKitoSlide(pill, () => {
        if (!pinned && was.shift) {
          pill.style.setProperty("--kito-head-away", was.shift);
          setAway(pill);
        }
        state = { run: 0, away: true };
        awayFor = was;
        watchList(was.list);
        place();
      });
    };

    const onTurn = () => {
      stopLooking?.();
      if (!phone.matches) {
        turned = awayFor;
        state = { run: 0, away: false };
        bring();
        return;
      }
      settleUntil = now() + KITO_TURN_SETTLE_MS;
      if (document.body?.getAttribute("data-theme-skin") !== "mizu") return;
      const look = () => {
        const pill = kitoHeadPillAny(document);
        if (!pill) return false;
        stopLooking?.();
        takeOver(pill);
        return true;
      };
      if (look() || typeof MutationObserver !== "function") return;
      // Runs before the new pill is painted.
      const observer = new MutationObserver(look);
      const timer = setTimeout(() => stopLooking?.(), KITO_TURN_LOOK_MS);
      stopLooking = () => {
        clearTimeout(timer);
        observer.disconnect();
        stopLooking = null;
      };
      observer.observe(document.body, { childList: true, subtree: true });
    };

    const onScroll = (event: Event) => {
      const list = event.target;
      if (!(list instanceof HTMLElement) || list.closest(KITO_OWN_SCROLL)) return;
      // On its side the wider layout has no pill: what was away is kept for the way back.
      if (!phone.matches) return;
      const pill = document.body?.getAttribute("data-theme-skin") === "mizu" ? kitoHeadPill(document) : null;
      // No pill on screen while the current one is only hidden (a message open over its
      // list): it keeps its state for the way back, and this scrolling moves nothing.
      if (!pill && current?.isConnected) {
        wasHidden = true;
        place();
        return;
      }
      if (pill !== current) {
        // Another page or app: its pill starts in place.
        bring();
        if (current) hiddenWatch?.unobserve(current);
        current = pill;
        state = { run: 0, away: false };
        wasHidden = false;
        if (pill) hiddenWatch?.observe(pill);
      }
      // The bounce past either end of a list (iOS) is no scrolling: only the range
      // the list really has counts, so the spring back does not bring the pill.
      const max = kitoScrollRange(list);
      const top = Math.min(Math.max(list.scrollTop, 0), max);
      const delta = top - (tops.get(list) ?? top);
      tops.set(list, top);
      if (!pill) return;
      if (wasHidden) {
        wasHidden = false;
        settleUntil = now() + KITO_HEAD_SETTLE_MS;
      }
      // A list that scrolls less than the pill is tall keeps it: there is nothing to make room for.
      if (kitoHeadStays(pill, document.activeElement) || max < kitoHeadRestingBottom(pill) + KITO_HEAD_GAP) {
        state = { run: 0, away: false };
        bring();
        return;
      }
      // Just back from a message: the list finds its place again; the pill stays as it was.
      if (now() < settleUntil) {
        if (top < KITO_HEAD_TOP) {
          state = { run: 0, away: false };
          bring();
        }
        placeBack();
        return;
      }
      state = kitoHeadNext(state, top, delta);
      if (state.away) send(pill, list);
      else bring();
    };

    phone.addEventListener?.("change", onTurn);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    window.addEventListener(MIZU_HEAD_PINNED_EVENT, onPinned);
    window.addEventListener("storage", onPinned);
    window.addEventListener(KITO_HEAD_REST_EVENT, onRest);
    window.addEventListener(KITO_HEAD_AWAY_EVENT, onAway);
    return () => {
      stopLooking?.();
      phone.removeEventListener?.("change", onTurn);
      document.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener(MIZU_HEAD_PINNED_EVENT, onPinned);
      window.removeEventListener("storage", onPinned);
      window.removeEventListener(KITO_HEAD_REST_EVENT, onRest);
      window.removeEventListener(KITO_HEAD_AWAY_EVENT, onAway);
      hiddenWatch?.disconnect();
      bring();
      document.body?.removeAttribute(KITO_FOOT_AWAY);
    };
  }, []);

  return null;
}
