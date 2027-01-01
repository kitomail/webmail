"use client";

import { useEffect } from "react";

/** kitomail: how far the keyboard must cover the page before it counts as open. */
const KEYBOARD_MIN = 120;
const PHONE_QUERY = "(max-width: 767px)";

/**
 * kitomail: iOS does not shrink the page when the keyboard opens, it only
 * scrolls it, and CSS can't tell where the keyboard starts. This marks
 * `<html data-kito-kb>` while the on-screen keyboard (or the bar above a
 * hardware keyboard) covers the page, and keeps `--kito-vv-bottom` at the
 * visible area's lower edge, measured from the top of the layout viewport -
 * where a `position: fixed` footer has to end to sit just above it.
 */
export function computeKeyboard(
  layoutHeight: number,
  vv: { height: number; offsetTop: number } | null,
): { open: boolean; bottom: number } {
  if (!vv) return { open: false, bottom: layoutHeight };
  const bottom = vv.offsetTop + vv.height;
  const covered = layoutHeight - vv.height;
  return { open: covered >= KEYBOARD_MIN, bottom: Math.round(bottom) };
}

/** kitomail: fields that bring up the keyboard (not the iOS date, time or choice pickers). */
const TYPED_FIELD = 'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="date"]):not([type="time"]):not([type="color"]):not([type="range"]), textarea, [contenteditable="true"], [contenteditable="plaintext-only"]';

/**
 * kitomail (16.12.2026): where a tapped field is ours to focus, so that iOS does not move
 * the page - the sheets (r4a) and, on the phone, the composer. In the composer iOS moved the
 * whole page up by the keyboard's reach for Subject and the text, and the composer's head
 * (✕, clock, send) went out of sight.
 */
const OWN_FOCUS = "[data-kito-dialog-sheet], [data-composer-panels], [data-kito-cv-note-field]";

/**
 * kitomail: the texts with formatting we focus ourselves (ProseMirror) - the composer's, and since
 * r5g (17.12.2026, measured: the sheet 56 pt up) the ones in sheets, such as Signature and
 * Out of office. A tap there places the caret where it lands; iOS moves nothing.
 * r7t (24.12.2026): and a contact's note, written right in the contact view.
 */
const OWN_TEXT = '[data-composer-panels] [contenteditable="true"], [data-kito-dialog-sheet] [contenteditable="true"], [data-kito-cv-note-field]';

/** kitomail: where iOS moving the page anyway is undone once it has come to rest (settle). */
const KEPT_STILL = "[data-composer-panels], [data-kito-dialog-sheet], [data-kito-cv-note-field]";

/**
 * kitomail (r6v, 21.12.2026, measured): moving between the composer's fields with the keys above
 * the keyboard (⌃ ⌄), iOS sets the focus itself and pushes the whole page up (74 px, about 100 ms
 * after the focus); the safety net (settle) brought it back only after 350 ms of rest, so the page
 * went visibly up and down. A focus that comes with the keyboard already up and no finger on the
 * screen just before is such a move; for a short while after it, iOS moving the page is undone at
 * once, as in the sheets (12.12.2026). Everything else (unlocking the phone) keeps the calm settle.
 */
export const KITO_ARROW_TOUCH_GAP = 800;
export const KITO_ARROW_UNDO_FOR = 700;
export function isArrowFocus(keyboardUp: boolean, inComposer: boolean, sinceTouch: number): boolean {
  return keyboardUp && inComposer && sinceTouch > KITO_ARROW_TOUCH_GAP;
}

/** Inside the text, these keep their own tap (a link, a picture, a box to tick). */
const OWN_TAP = "a, img, button, input, label, [data-drag-handle]";

/**
 * kitomail (16.12.2026, measured): with the keyboard up, iOS lets a swipe that starts
 * outside anything scrollable (the strip above the keyboard, the head, the fields) push the
 * whole composer up as one. Only a list that can still scroll that way may take the swipe.
 * Returns whether the swipe has to be kept from iOS.
 */
export function swipeEscapes(target: Element | null, boundary: Element | null, dy: number): boolean {
  for (let el = target; el && el !== boundary?.parentElement; el = el.parentElement) {
    if (!(el instanceof HTMLElement)) continue;
    const overflow = getComputedStyle(el).overflowY;
    if (overflow !== "auto" && overflow !== "scroll") continue;
    if (el.scrollHeight <= el.clientHeight + 1) continue;
    // dy > 0: finger moves down, the list scrolls towards its top.
    if (dy > 0 && el.scrollTop > 0) return false;
    if (dy < 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return false;
    if (dy === 0) return false;
  }
  return true;
}

/** kitomail: put the caret at a screen point (WebKit: caretRangeFromPoint). Returns whether it did. */
export function caretRangeAt(root: HTMLElement, x: number, y: number): Range | null {
  const doc = root.ownerDocument;
  const fromPoint = (doc as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }).caretRangeFromPoint;
  const range = typeof fromPoint === "function" ? fromPoint.call(doc, x, y) : null;
  return range && root.contains(range.startContainer) ? range : null;
}

function setCaret(root: HTMLElement, range: Range | null): boolean {
  if (!range || !root.contains(range.startContainer)) return false;
  const selection = root.ownerDocument.getSelection();
  if (!selection) return false;
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

export function placeCaretAt(root: HTMLElement, x: number, y: number): boolean {
  return setCaret(root, caretRangeAt(root, x, y));
}

/**
 * kitomail (16.12.2026, measured): opening the keyboard for the composer's text - a field as
 * tall as the writing area - made iOS push the page up by 177 px every time, wherever the caret was;
 * opening it for a small field at the top (Subject) and moving the focus while the keyboard is up
 * moved nothing. So a tap in the text opens the keyboard on this tiny field at the top of the
 * screen first, and the focus goes on into the text once the keyboard is up.
 */
function focusProxy(doc: Document): HTMLInputElement {
  let proxy = doc.querySelector<HTMLInputElement>("input[data-kito-focus-proxy]");
  if (!proxy) {
    proxy = doc.createElement("input");
    proxy.setAttribute("data-kito-focus-proxy", "");
    proxy.setAttribute("aria-hidden", "true");
    proxy.setAttribute("autocomplete", "off");
    proxy.tabIndex = -1;
    // 16 px so iOS does not zoom; invisible and out of the way of every tap.
    proxy.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;border:0;padding:0;margin:0;font-size:16px;pointer-events:none;";
    doc.body.appendChild(proxy);
  }
  return proxy;
}

/** kitomail: room kept between the caret and the keyboard (about two lines). */
const CARET_GAP = 48;

/** kitomail: the nearest element that scrolls the composer's text (the text alone, or fields and text). */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node && !node.matches("section[data-pane]"); node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === "auto" || overflow === "scroll") return node;
  }
  return null;
}

/**
 * kitomail (16.12.2026): a tap low in the composer's text left the caret where the keyboard
 * was about to open, so iOS pushed the page up to show it and the head disappeared for a moment.
 * The text moves first, so the caret already sits above the keyboard (visibleBottom: where the
 * visible area will end). Where the text cannot scroll that far, room is added below it for as
 * long as the keyboard is up. Returns the element that got that room, if any.
 */
export function keepCaretAboveKeyboard(editor: HTMLElement, visibleBottom: number, at?: Range | null): HTMLElement | null {
  let range = at ?? null;
  if (!range) {
    const selection = editor.ownerDocument.getSelection();
    if (!selection || selection.rangeCount === 0) return null;
    range = selection.getRangeAt(0);
  }
  let bottom = typeof range.getBoundingClientRect === "function" ? range.getBoundingClientRect().bottom : 0;
  if (!bottom) {
    // An empty line has no box of its own: its block counts.
    const node = range.startContainer;
    const block = node instanceof Element ? node : node.parentElement;
    bottom = block?.getBoundingClientRect().bottom ?? 0;
  }
  const limit = visibleBottom - CARET_GAP;
  if (!bottom || bottom <= limit) return null;
  const scroller = scrollParent(editor);
  if (!scroller) return null;
  const need = Math.ceil(bottom - limit);
  const room = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
  let padded: HTMLElement | null = null;
  if (room < need) {
    scroller.style.paddingBottom = `${need - room}px`;
    padded = scroller;
  }
  scroller.scrollTop += need;
  return padded;
}

/** Room left between a field and the keyboard (or the top of the content window). */
const FIELD_GAP = 12;

/**
 * kitomail (12.12.2026): a field tapped in a sheet moves only if the
 * keyboard covers it (or it sits above the content window), and then only just far
 * enough to be seen. A field already in view stays where it is; nothing follows typing.
 * Replaces 11.12.2026 (row to the top of the content window). Returns whether it moved.
 */
export function scrollFieldIntoView(field: HTMLElement, visibleBottom: number): boolean {
  const content = field.closest<HTMLElement>("[data-kito-dialog-sheet] [data-kito-sheet-content]");
  if (!content) return false;
  const row = field.closest<HTMLElement>("[data-kito-row]") ?? field;
  const box = content.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  const bottomEdge = Math.min(box.bottom, visibleBottom) - FIELD_GAP;
  let delta = 0;
  if (r.bottom > bottomEdge) delta = r.bottom - bottomEdge;
  else if (r.top < box.top) delta = r.top - box.top - FIELD_GAP;
  if (Math.abs(delta) < 1) return false;
  const top = Math.max(0, content.scrollTop + delta);
  if (typeof content.scrollTo === "function") content.scrollTo({ top, behavior: "smooth" });
  else content.scrollTop = top;
  return true;
}

export function KitoKeyboardHost() {
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport || !window.matchMedia) return;
    const vv = window.visualViewport;
    const root = document.documentElement;
    let frame = 0;
    // The page's height without a keyboard: iOS 26 shrinks innerHeight part of
    // the way while the keyboard is up, so the height seen before typing counts.
    let baseline = window.innerHeight;
    // kitomail: room added below the composer's text while the keyboard is up (keepCaretAboveKeyboard),
    // and a tap in the text waiting for the keyboard to open (focusProxy).
    let padded: HTMLElement | null = null;
    let pending: { editor: HTMLElement; range: Range | null; timer: number; waiting?: boolean } | null = null;
    // kitomail (r7l): the text we opened the keyboard for, for as long as it keeps the focus (onTouchStart).
    let opened: HTMLElement | null = null;
    const intoText = () => {
      const wait = pending;
      pending = null;
      if (!wait) return;
      window.clearTimeout(wait.timer);
      // The text moves first, so the caret is already in sight when the focus arrives - a caret
      // behind the keyboard made iOS push the page again (16.12.2026: "the further down").
      if (wait.range) padded = keepCaretAboveKeyboard(wait.editor, vv.offsetTop + vv.height, wait.range) ?? padded;
      wait.editor.focus({ preventScroll: true });
      opened = wait.editor;
      setCaret(wait.editor, wait.range);
    };
    // kitomail (r7l, 23.12.2026): the text got the focus without a tap of ours - the keyboard came with
    // the focus the app itself set (a reply, a reopened draft), or by the keys above the keyboard. With
    // attachments above the text the caret could stand behind the keyboard. Same rule as for a tap:
    // only if it is covered, and only the message scrolls, never the page.
    const showCaret = (field: Element | null) => {
      if (!(field instanceof HTMLElement) || !field.matches('[data-composer-panels] [contenteditable="true"], [data-kito-cv-note-field]')) return;
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (document.activeElement !== field || !root.hasAttribute("data-kito-kb")) return;
        padded = keepCaretAboveKeyboard(field, vv.offsetTop + vv.height) ?? padded;
      }));
    };
    const apply = () => {
      frame = 0;
      const phone = window.matchMedia(PHONE_QUERY).matches;
      const active = document.activeElement;
      const typing = !!active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT" || (active as HTMLElement).isContentEditable);
      if (!typing) baseline = window.innerHeight;
      const { open, bottom } = computeKeyboard(Math.max(baseline, window.innerHeight), vv);
      // The raw numbers too, so the stylesheet can be tuned without a new build.
      root.style.setProperty("--kito-vv-top", `${Math.round(vv.offsetTop)}px`);
      root.style.setProperty("--kito-vv-h", `${Math.round(vv.height)}px`);
      root.style.setProperty("--kito-ih", `${window.innerHeight}px`);
      if (phone && typing && open) {
        const opening = !root.hasAttribute("data-kito-kb");
        root.setAttribute("data-kito-kb", "");
        root.style.setProperty("--kito-vv-bottom", `${bottom}px`);
        // Two frames: the composer may change its layout the moment the keyboard opens (fields
        // pinned or scrolling with the text); the text moves on the layout that then stands.
        if (pending && !pending.waiting) {
          pending.waiting = true;
          requestAnimationFrame(() => requestAnimationFrame(intoText));
        } else if (opening && !pending) showCaret(active);
      } else {
        root.removeAttribute("data-kito-kb");
        root.style.removeProperty("--kito-vv-bottom");
        if (padded) { padded.style.paddingBottom = ""; padded = null; }
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(apply); };
    // kitomail (16.12.2026): the composer stays at the top of the screen. If iOS moved the
    // page anyway (the ⌃ ⌄ keys above the keyboard, a field focused by the app, the phone unlocked
    // with the caret in a field), it goes back once the page has come to rest (350 ms after the
    // last move) - never during the move, so nothing shakes.
    let back = 0;
    const settle = () => {
      window.clearTimeout(back);
      back = window.setTimeout(() => {
        if (!window.matchMedia(PHONE_QUERY).matches || !document.querySelector(KEPT_STILL)) return;
        if (window.scrollY !== 0 || vv.offsetTop > 0.5) window.scrollTo(0, 0);
      }, 350);
    };
    // kitomail (16.12.2026, variant A): locking the phone or switching apps closes the keyboard
    // in the composer. Unlocked with the keyboard still up, iOS moved the page in several steps and
    // the head jumped; now nothing is open to move, and a tap continues (caret where it lands).
    // r5h (17.12.2026, variant A): in sheets too - unlocked, iOS brought the keyboard back over
    // the field (Signature, Out of office, a contact's Notes) and it had to be swiped up again.
    const onVisible = () => {
      if (document.visibilityState === "visible") { settle(); return; }
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.closest(OWN_FOCUS)) active.blur();
    };
    // r6v: when the last finger came down, and until when iOS moving the page after a move with
    // the keys above the keyboard is undone at once.
    let lastTouch = -Infinity;
    let arrowUntil = 0;
    // kitomail (12.12.2026, measured): iOS moves the page when a field takes the focus
    // with the keyboard up. Answered in the next frame, the sheet showed one frame too high
    // (a jolt, and the page behind it in the gap above the keyboard); answered at once, it is
    // back in place before that frame is drawn.
    const now = () => {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      apply();
      if (performance.now() < arrowUntil && root.hasAttribute("data-kito-kb") && document.querySelector(KEPT_STILL)
        && window.matchMedia(PHONE_QUERY).matches && (window.scrollY !== 0 || vv.offsetTop > 0.5)) {
        window.scrollTo(0, 0);
      }
      // kitomail (16.12.2026): iOS also moves the page without a tap - unlocking the phone
      // with the caret still in a field brings the keyboard back and the page up with it.
      if (root.hasAttribute("data-kito-kb") && document.querySelector(KEPT_STILL)) settle();
    };
    // A field tapped in a sheet: into view, once the keyboard has opened and the
    // sheet has followed the visible area (kitomail.css, 1z-z37) - only if covered.
    let lift = 0;
    const onFocusIn = (event: FocusEvent) => {
      schedule();
      const field = event.target instanceof HTMLElement ? event.target : null;
      if (!field || !field.matches(TYPED_FIELD) || !window.matchMedia(PHONE_QUERY).matches) return;
      if (field.closest("[data-composer-panels], [data-kito-cv-note-field]")) {
        if (isArrowFocus(root.hasAttribute("data-kito-kb"), true, performance.now() - lastTouch)) {
          arrowUntil = performance.now() + KITO_ARROW_UNDO_FOR;
          showCaret(field);
        }
        settle();
        return;
      }
      if (!field.closest("[data-kito-dialog-sheet]")) return;
      window.clearTimeout(lift);
      lift = window.setTimeout(() => { if (document.activeElement === field) scrollFieldIntoView(field, vv.offsetTop + vv.height); }, 350);
    };
    // kitomail (12.12.2026, measured): even answered at once, iOS still shows the sheet
    // jump for a frame when it moves the page for a tapped field (it moves it outside the page).
    // So a short tap on a field in a sheet focuses it here, without letting iOS move anything;
    // whether the keyboard covers it is ours to answer (scrollFieldIntoView). A tap into the
    // field already typed in, a drag, pickers (date, choice) and fields outside sheets stay iOS's.
    let tap: { x: number; y: number; at: number; field: HTMLElement; text: boolean } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      tap = null;
      lastTouch = performance.now();
      if (event.touches.length !== 1 || !window.matchMedia(PHONE_QUERY).matches) return;
      const target = event.target instanceof Element ? event.target : null;
      // A text with formatting (composer, sheets): the whole editor takes the focus, the caret goes
      // where the finger is.
      const text = target?.closest<HTMLElement>(OWN_TEXT) ?? null;
      if (text) {
        // r7l (23.12.2026): a reply or a reopened draft has the focus in the text from the start, but no
        // keyboard yet. That first tap is ours too: left to iOS, it pushed the page or left the caret
        // behind the keyboard - the more so with attachments standing above the text.
        const typedIn = text === document.activeElement && (root.hasAttribute("data-kito-kb") || opened === text);
        if (typedIn || target?.closest(OWN_TAP)) return;
        const point = event.touches[0];
        tap = { x: point.clientX, y: point.clientY, at: Date.now(), field: text, text: true };
        return;
      }
      const field = target?.closest<HTMLElement>(TYPED_FIELD) ?? null;
      if (!field || field.isContentEditable || field === document.activeElement || !field.closest(OWN_FOCUS)) return;
      if ((field as HTMLInputElement).disabled || (field as HTMLInputElement).readOnly) return;
      const point = event.touches[0];
      tap = { x: point.clientX, y: point.clientY, at: Date.now(), field, text: false };
    };
    const onTouchMove = (event: TouchEvent) => {
      const point = event.touches[0];
      if (tap && point && (Math.abs(point.clientX - tap.x) > 10 || Math.abs(point.clientY - tap.y) > 10)) tap = null;
    };
    // kitomail (16.12.2026): with the keyboard up in the composer, a swipe the composer's own
    // lists cannot take stays with us, so iOS does not push the page (head, fields, text) up.
    // r5h (17.12.2026, measured: New folder): the same with a sheet open and no composer - the
    // whole sheet could be swiped up with the keyboard up and sprang back on letting go.
    // r5i (17.12.2026, measured: Contacts, search without hits): the same on every page of the
    // app (with the navigation bar; not the sign-in page, which scrolls as a whole) - only a list
    // that can still scroll that way takes the swipe.
    let lastY = 0;
    const onSwipeStart = (event: TouchEvent) => { if (event.touches.length === 1) lastY = event.touches[0].clientY; };
    const onSwipe = (event: TouchEvent) => {
      if (event.touches.length !== 1 || !root.hasAttribute("data-kito-kb") || !window.matchMedia(PHONE_QUERY).matches) return;
      const pane = document.querySelector("[data-composer-panels]")?.closest("section[data-pane]") ?? null;
      const sheetOpen = !!document.querySelector("[data-kito-dialog-sheet]");
      const appPage = !!document.querySelector("nav[data-mobile-navigation]");
      if (!pane && !sheetOpen && !appPage) return;
      const y = event.touches[0].clientY;
      const dy = y - lastY;
      lastY = y;
      const target = event.target instanceof Element ? event.target : null;
      // kitomail r5f (16.12.2026, measured): a sheet over the composer (Add recipients) sits
      // outside it; its own list may take the swipe by the same rule, its head and search field not.
      const sheet = target?.closest("[data-kito-dialog-sheet]") ?? null;
      let box: Element | null;
      if (sheet) box = sheet;
      else if (pane) box = target && pane.contains(target) ? pane : null;
      else if (sheetOpen) box = null;
      else box = document.body;
      if (event.cancelable && (!box || swipeEscapes(target, box, dy))) event.preventDefault();
    };
    const onTouchEnd = (event: TouchEvent) => {
      const done = tap;
      tap = null;
      if (!done || Date.now() - done.at > 500) return;
      event.preventDefault();
      if (done.text) {
        // The composer's text: the caret where the finger was (kept from the tap); failing that, the
        // editor's own place. Then the text moves so the caret is above the keyboard.
        const range = caretRangeAt(done.field, done.x, done.y);
        if (root.hasAttribute("data-kito-kb")) {
          // Keyboard already up: straight in, nothing moves (measured).
          if (range) padded = keepCaretAboveKeyboard(done.field, vv.offsetTop + vv.height, range) ?? padded;
          done.field.focus({ preventScroll: true });
          setCaret(done.field, range);
        } else {
          // Keyboard still closed: open it on the small field at the top, then into the text.
          if (pending) window.clearTimeout(pending.timer);
          pending = { editor: done.field, range, timer: window.setTimeout(intoText, 700) };
          focusProxy(document).focus({ preventScroll: true });
        }
        settle();
        return;
      }
      done.field.focus({ preventScroll: true });
      // The caret goes to the end; a second tap places it, as iOS does.
      const input = done.field as HTMLInputElement;
      try { input.setSelectionRange?.(input.value.length, input.value.length); } catch { /* email, number: no caret API */ }
      if (done.field.closest("[data-composer-panels]")) settle();
    };
    document.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    document.addEventListener("touchmove", onTouchMove, { capture: true, passive: true });
    document.addEventListener("touchend", onTouchEnd, { capture: true, passive: false });
    document.addEventListener("touchstart", onSwipeStart, { capture: true, passive: true });
    document.addEventListener("touchmove", onSwipe, { capture: true, passive: false });
    vv.addEventListener("resize", now);
    vv.addEventListener("scroll", now);
    window.addEventListener("scroll", now, { passive: true });
    const onFocusOut = (event: FocusEvent) => {
      if (event.target === opened) opened = null;
      schedule();
    };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    document.addEventListener("visibilitychange", onVisible);
    apply();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener("touchstart", onTouchStart, { capture: true });
      document.removeEventListener("touchmove", onTouchMove, { capture: true });
      document.removeEventListener("touchend", onTouchEnd, { capture: true });
      document.removeEventListener("touchstart", onSwipeStart, { capture: true });
      document.removeEventListener("touchmove", onSwipe, { capture: true });
      vv.removeEventListener("resize", now);
      vv.removeEventListener("scroll", now);
      window.removeEventListener("scroll", now);
      document.removeEventListener("focusin", onFocusIn);
      window.clearTimeout(lift);
      window.clearTimeout(back);
      if (pending) window.clearTimeout(pending.timer);
      document.querySelector("input[data-kito-focus-proxy]")?.remove();
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("visibilitychange", onVisible);
      root.removeAttribute("data-kito-kb");
      for (const name of ["--kito-vv-bottom", "--kito-vv-top", "--kito-vv-h", "--kito-ih"]) root.style.removeProperty(name);
    };
  }, []);
  return null;
}
