"use client";

import { useLayoutEffect } from "react";

/**
 * kitomail (r7r, 24.12.2026): what is on the page right now, as marks on <html>, so that
 * kitomail.css can ask `html[data-kito-has-nav]` instead of `body:has(nav[...])`.
 *
 * Why: in Chrome (Android, Windows; also Edge) one rule of the form `body:has(X) Y` with a Y
 * on the page is enough for every element added anywhere to restyle the whole page. With a
 * mail list that adds rows while it scrolls, that was 13 ms per row instead of 1, and the list
 * stuttered. Safari is not affected. So: no `:has()` on html, body or another box around a
 * list in kitomail.css with something behind it (`body:has(X)` alone is fine).
 *
 * The marks follow in the same step as the change and before it is painted (MutationObserver);
 * nothing is measured, and only a mark that changes is written.
 */

/** Fields one types in (kitomail.css, 1z-z85: the bars at the bottom make room for the keyboard). */
const TYPING =
  'input:not([type="checkbox"],[type="radio"],[type="button"],[type="submit"],[type="reset"],[type="range"],[type="color"],[type="file"],[type="image"],[type="hidden"]),textarea,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"]';

const FOCUS_PROXY = "input[data-kito-focus-proxy]";

const MAIL_HEAD = "header[data-mobile-mail-header]";

/** On <html>, `data-kito-has-<name>` while an element that matches is on the page. */
export const KITO_PAGE_MARKS = {
  nav: "nav[data-mobile-navigation]",
  "nav-pinned": "nav[data-kito-mz-pinned]",
  calendar: '[data-tour="calendar-view"]',
  files: '[data-testid="files-sidebar-drawer"]',
  settings: '[data-tour="settings-tabs"]',
  "select-bar": "[data-kito-select-bar]",
  "empty-fab": "button[data-kito-empty-fab]",
  "head-away": ":is(header[data-mobile-mail-header],[data-kito-files-head],[data-kito-settings-head])[data-kito-head-away]",
  drawer: "[data-drawer-scrim]",
  sheet: '[data-kito-dialog-sheet],[role="menu"][data-kito-sheet],[data-kito-action-sheet]',
  dialog: "[data-kito-dialog-sheet]",
  composer: "section[data-pane] [data-composer-panels]",
  "conversation-after": "[data-mv-conversation-after]",
  "compose-window": "[data-mv-compose-window]",
  "compose-inline": "[data-mv-compose-inline]",
  rail: "[data-kito-rail]",
} as const;

/**
 * On a page's card on the desktop (`data-mv-card`), `data-kito-holds="contacts sidebar"`: which of
 * these it holds.
 */
const CARD = "[data-mv-card]";
const CARD_PARTS = {
  contacts: '[data-tour="contacts-list"]',
  calendar: '[data-tour="calendar-view"]',
  sidebar: '[data-pane="sidebar"]',
} as const;

/** A page of a menu that opens as a sheet from below. */
const MENU_PAGE = '[role="menu"][data-kito-sheet] [data-kito-sheet-page]';
const SEPARATOR = '[role="separator"]';
const ICON = ':scope > svg:first-child, :scope > [role="menuitem"] > svg:first-child';

const ENTRY = ':is([role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"])';
const ENTRY_OR_OPTION = ':is([role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"])';

/**
 * In such a menu, `data-kito-sep` on the separators, `data-kito-plain` on the entries without an
 * icon and `data-kito-wrap` on a box around an entry: kitomail.css draws the lines and corners by
 * what stands before an entry, and `[role="separator"] + *` made Chrome restyle a whole list for
 * every row added to it. For the same reason `data-kito-after-entry` (r7x, 25.12.2026) on an entry
 * right behind another one, instead of `[role="menuitem"] + [role="menuitem"]`.
 */
function markMenuPage(page: Element): void {
  for (const line of page.querySelectorAll(SEPARATOR)) write(line, "data-kito-sep", "");
  for (const box of page.querySelectorAll(`[data-kito-wrap], div:has(> ${ENTRY})`)) {
    write(box, "data-kito-wrap", box.querySelector(`:scope > ${ENTRY}`) ? "" : null);
  }
  for (const entry of page.children) {
    write(entry, "data-kito-plain", entry.matches(SEPARATOR) || entry.querySelector(ICON) ? null : "");
  }
  for (const entry of page.querySelectorAll(`${ENTRY_OR_OPTION}, [data-kito-after-entry]`)) {
    write(entry, "data-kito-after-entry", entry.matches(ENTRY_OR_OPTION) && entry.previousElementSibling?.matches(ENTRY_OR_OPTION) ? "" : null);
  }
}

const FOOTER = "[data-composer-footer]";
let marksAboveFooter = false;

/**
 * kitomail (r7x, 25.12.2026): `data-kito-above-footer` on what stands right above the composer's bar,
 * which keeps room for it (kitomail.css). `:has(+ [data-composer-footer])` there cost a mail list the
 * same as the rules above.
 */
function markAboveFooter(doc: Document, footers: Element[]): void {
  if (footers.length === 0 && !marksAboveFooter) return;
  const above = new Set(footers.map((footer) => footer.previousElementSibling));
  for (const el of doc.querySelectorAll("[data-kito-above-footer]")) if (!above.has(el)) el.removeAttribute("data-kito-above-footer");
  for (const el of above) if (el && !el.matches(FOOTER)) write(el, "data-kito-above-footer", "");
  marksAboveFooter = footers.length > 0;
}

export type KitoPageMark = keyof typeof KITO_PAGE_MARKS | "mail-head" | "typing" | "focus-proxy";

const MARKS = Object.entries(KITO_PAGE_MARKS) as [keyof typeof KITO_PAGE_MARKS, string][];
const ANY = [...MARKS.map(([, selector]) => selector), MAIL_HEAD, CARD, FOOTER].join(",");

export function kitoMarkAttribute(name: KitoPageMark): string {
  return `data-kito-has-${name}`;
}

function write(el: Element, attribute: string, value: string | null): void {
  if (el.getAttribute(attribute) === value) return;
  if (value === null) el.removeAttribute(attribute);
  else el.setAttribute(attribute, value);
}

function set(root: HTMLElement, name: KitoPageMark, value: string | null): void {
  write(root, kitoMarkAttribute(name), value);
}

/** The marks for the field that has the focus. */
export function syncKitoFocusMarks(doc: Document): void {
  const active = doc.activeElement;
  const focused = !!active && active !== doc.body && active.matches(":focus");
  set(doc.documentElement, "typing", focused && active.matches(TYPING) ? "" : null);
  set(doc.documentElement, "focus-proxy", focused && active.matches(FOCUS_PROXY) ? "" : null);
}

/**
 * Brings all marks up to date. `mail-head` says "shown", or "hidden" while a mail head is in a
 * hidden pane (a message open on the phone). Returns the mail heads on the page.
 */
export function syncKitoPageMarks(doc: Document): Element[] {
  const root = doc.documentElement;
  const found = [...doc.querySelectorAll(ANY)];
  for (const [name, selector] of MARKS) set(root, name, found.some((el) => el.matches(selector)) ? "" : null);
  const heads = found.filter((el) => el.matches(MAIL_HEAD));
  set(root, "mail-head", heads.length === 0 ? null : heads.some((head) => head.parentElement?.closest(".hidden")) ? "hidden" : "shown");
  for (const card of found) {
    if (!card.matches(CARD)) continue;
    const holds = Object.entries(CARD_PARTS).filter(([, selector]) => card.querySelector(selector)).map(([name]) => name);
    write(card, "data-kito-holds", holds.length > 0 ? holds.join(" ") : null);
  }
  if (root.hasAttribute(kitoMarkAttribute("sheet"))) doc.querySelectorAll(MENU_PAGE).forEach(markMenuPage);
  markAboveFooter(doc, found.filter((el) => el.matches(FOOTER)));
  syncKitoFocusMarks(doc);
  return heads;
}

/** Attributes that make an element match or stop matching while it stays on the page. */
const WATCHED = [
  "class",
  "role",
  "data-mobile-navigation",
  "data-kito-mz-pinned",
  "data-kito-head-away",
  "data-kito-sheet",
  "data-kito-dialog-sheet",
  "data-kito-action-sheet",
  "data-kito-select-bar",
  "data-kito-empty-fab",
  "data-kito-rail",
  "data-mv-card",
  "data-tour",
  "data-pane",
];

/** Starts watching the page; returns how to stop. */
export function watchKitoPageMarks(doc: Document): () => void {
  let heads = syncKitoPageMarks(doc);
  const observer = new MutationObserver((records) => {
    // A class only matters where it hides or shows a mail head.
    if (records.every((record) => record.attributeName === "class" && !heads.some((head) => record.target !== head && record.target.contains(head)))) return;
    heads = syncKitoPageMarks(doc);
  });
  observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: WATCHED });
  const onFocus = () => syncKitoFocusMarks(doc);
  const onLeave = (event: FocusEvent) => {
    // From field to field: the next focusin says so, without a step in between.
    if (event.relatedTarget instanceof Element && event.relatedTarget.matches(TYPING)) return;
    syncKitoFocusMarks(doc);
  };
  doc.addEventListener("focusin", onFocus);
  doc.addEventListener("focusout", onLeave);
  window.addEventListener("focus", onFocus);
  window.addEventListener("blur", onFocus);
  return () => {
    observer.disconnect();
    doc.removeEventListener("focusin", onFocus);
    doc.removeEventListener("focusout", onLeave);
    window.removeEventListener("focus", onFocus);
    window.removeEventListener("blur", onFocus);
    for (const [name] of MARKS) set(doc.documentElement, name, null);
    for (const name of ["mail-head", "typing", "focus-proxy"] as const) set(doc.documentElement, name, null);
  };
}

export function KitoPageMarks() {
  useLayoutEffect(() => {
    if (typeof MutationObserver === "undefined" || !document.body) return;
    return watchKitoPageMarks(document);
  }, []);

  return null;
}
