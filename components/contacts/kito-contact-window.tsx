"use client";

import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type Ref } from "react";
import { observeElementRect, useVirtualizer, type Range, type Virtualizer } from "@tanstack/react-virtual";
import type { ContactCard } from "@/lib/jmap/types";
import { getContactDisplayName, getContactPrimaryEmail } from "@/stores/contact-store";

/** Rows drawn above and below the screen. */
export const KITO_CONTACT_OVERSCAN = 8;
/**
 * Rows come and go in blocks of this many: every change to the page has a price of its own in
 * Chrome, however small it is, and a row at a time paid it with almost every frame.
 */
export const KITO_CONTACT_BLOCK = 4;
/** A row's height until one like it has been measured (px): two lines (kitomail.css). */
const ROW_GUESS = 66.72;
/** The room above a letter's first row, but for the list's first (kitomail.css, 1z-z57). */
const GAP_GUESS = 10;

export type ContactVirtualizer = Virtualizer<HTMLDivElement, HTMLDivElement>;

/** What a row needs to be one of many that are not all drawn. */
export interface KitoContactRowPlace {
  index: number;
  count: number;
  /** Not the first under its letter: a line above it (kitomail.css). */
  line: boolean;
  measureRef: (row: HTMLDivElement | null) => void;
}

export interface KitoContactWindowHandle {
  /** Scrolls the contact's row into view; it is drawn then, if it was not. */
  reveal: (contactId: string) => void;
}

/** Rows measured so far, by what makes a row taller. Only guesses, so they may outlive a list. */
const heights = new Map<string, number>();

/** Which lines a contact's row has (contact-list-item.tsx). */
export function contactRowShape(contact: ContactCard, density: string): string {
  const name = getContactDisplayName(contact);
  const email = getContactPrimaryEmail(contact);
  const org = contact.organizations ? Object.values(contact.organizations)[0]?.name : undefined;
  return `${density}|${density !== "extra-compact" && email && name ? 1 : 0}|${density === "comfortable" && org ? 1 : 0}`;
}

/**
 * What scrolls: the box around the listbox. Taken from the page and not from the list's ref: when
 * both come up together, React fills in the ref of the outer one only after the effects in here.
 */
export function contactScrollerOf(root: HTMLElement | null): HTMLDivElement | null {
  return root?.closest<HTMLDivElement>('[role="listbox"]')?.parentElement as HTMLDivElement | null ?? null;
}

/** The rows to draw for those on screen: some more on both sides, in whole blocks. */
export function kitoContactRange({ startIndex, endIndex, overscan, count }: Range): number[] {
  const from = Math.max(0, Math.floor((startIndex - overscan) / KITO_CONTACT_BLOCK) * KITO_CONTACT_BLOCK);
  const to = Math.min(count, Math.ceil((endIndex + 1 + overscan) / KITO_CONTACT_BLOCK) * KITO_CONTACT_BLOCK);
  return Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);
}

/** Keeps the last size while the list is hidden (no size), as Mail's list does on the phone. */
export function observeShownRect<TItem extends Element>(instance: Virtualizer<HTMLDivElement, TItem>, onRect: (rect: { width: number; height: number }) => void) {
  return observeElementRect(instance, (rect) => { if (rect.height > 0) onRect(rect); });
}

/**
 * kitomail (r7s, 24.12.2026, phone): of the contacts, only the rows on screen and a few around
 * them are on the page, as in Mail. All of them at once (1,050 contacts, 71,000 px) made the
 * list stutter on Android and iPhone: every frame dealt with every row, and coming back from a
 * contact built all of them anew.
 *
 * The look is the one from before: a section per letter, as tall as all its rows, so the
 * letter in its column stays where it was; the rows not drawn are one empty box above and one
 * below the drawn ones.
 */
export function KitoContactWindow({ sections, letters, density, startAt, renderRow, ref }: {
  sections: { letter: string; items: ContactCard[] }[];
  /** Whether each section shows its letter; else there is one section without. */
  letters: boolean;
  density: string;
  /** The contact to open the list at (the one just closed). */
  startAt: string | null;
  /** Draws a row. A new function draws all rows on screen anew, the same one only new rows. */
  renderRow: (contact: ContactCard, place: KitoContactRowPlace) => ReactElement;
  ref?: Ref<KitoContactWindowHandle>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const gap = useRef(GAP_GUESS);

  const { rows, firsts, heads } = useMemo(() => {
    const all: ContactCard[] = [];
    const starts = new Set<number>();
    const heads = new Set<number>();
    for (const { items } of sections) {
      if (all.length > 0) starts.add(all.length);
      heads.add(all.length);
      for (const contact of items) all.push(contact);
    }
    return { rows: all, firsts: starts, heads };
  }, [sections]);
  const shapes = useMemo(() => rows.map((contact) => contactRowShape(contact, density)), [rows, density]);

  const estimateSize = useCallback(
    (index: number) => (heights.get(shapes[index]) ?? ROW_GUESS) + (firsts.has(index) ? gap.current : 0),
    [shapes, firsts],
  );

  const measureElement = useCallback((row: HTMLDivElement, entry: ResizeObserverEntry | undefined, instance: ContactVirtualizer) => {
    const index = instance.indexFromElement(row);
    const placed = instance.measurementsCache[index];
    const height = entry?.borderBoxSize?.[0]?.blockSize ?? row.getBoundingClientRect().height;
    // Hidden (a contact open over the list): the known height stands.
    if (!(height > 0)) return placed?.size ?? ROW_GUESS;
    if (shapes[index]) heights.set(shapes[index], height);
    let size = height;
    if (firsts.has(index)) {
      const box = row.closest("[data-kito-contact-rows]");
      if (box) gap.current = parseFloat(getComputedStyle(box).paddingTop) || 0;
      size += gap.current;
    }
    // As in Mail (lib/virtual-row-measure.ts): a height that matches the guess is kept too.
    if (placed && placed.size === size && !instance.itemSizeCache.has(placed.key)) instance.itemSizeCache.set(placed.key, size);
    return size;
  }, [shapes, firsts]);

  // Where the first picture starts: the contact just closed in the middle, so its row is there
  // to be placed exactly (contact-list.tsx) before anything is painted.
  const [first] = useState(() => {
    const height = typeof window === "undefined" ? 0 : window.innerHeight;
    const index = startAt ? rows.findIndex((contact) => contact.id === startAt) : -1;
    let top = 0;
    for (let i = 0; i < index; i++) top += estimateSize(i);
    return { height, offset: index < 0 ? 0 : Math.max(0, top - height / 2) };
  });
  const [margin, setMargin] = useState(0);
  // Another place on the page (the head pill's room, the line about duplicates) moves the rows.
  useLayoutEffect(() => {
    const list = contactScrollerOf(root.current);
    if (!list || !root.current || list.clientHeight === 0) return;
    const top = root.current.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    setMargin((known) => (Math.abs(known - top) < 1 ? known : top));
  }, [renderRow]);

  // A contact that becomes its letter's first (searching) has that letter's room above it from
  // then on: another key, so it is measured as such.
  const itemKey = useCallback((index: number) => `${firsts.has(index) ? "first:" : ""}${rows[index]?.id ?? index}`, [rows, firsts]);

  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: rows.length,
    getScrollElement: () => contactScrollerOf(root.current),
    estimateSize,
    getItemKey: itemKey,
    overscan: KITO_CONTACT_OVERSCAN,
    rangeExtractor: kitoContactRange,
    scrollMargin: margin,
    initialRect: { width: 0, height: first.height },
    initialOffset: first.offset,
    observeElementRect: observeShownRect,
    measureElement,
  });
  const measureRef = virtualizer.measureElement;

  useImperativeHandle(ref, () => ({
    reveal: (contactId) => {
      const index = rows.findIndex((contact) => contact.id === contactId);
      if (index >= 0) virtualizer.scrollToIndex(index, { align: "auto" });
    },
  }), [rows, virtualizer]);

  const drawn = virtualizer.getVirtualItems();
  const from = drawn[0]?.index ?? 0;
  const to = drawn.length > 0 ? drawn[drawn.length - 1].index : -1;
  const place = virtualizer.measurementsCache;

  let start = 0;
  const parts = sections.map(({ letter, items }) => {
    const head = start;
    const last = head + items.length - 1;
    start += items.length;
    const a = Math.max(from, head);
    const b = Math.min(to, last);
    let content: ReactNode;
    // The room above the letter's first row is the section's own (kitomail.css), not the box's.
    const own = firsts.has(head) ? gap.current : 0;
    if (a > b) {
      content = <div aria-hidden="true" style={{ height: (place[last]?.end ?? 0) - (place[head]?.start ?? 0) - own }} />;
    } else {
      const above = (place[a]?.start ?? 0) - (place[head]?.start ?? 0) - (a > head ? own : 0);
      const below = (place[last]?.end ?? 0) - (place[b]?.end ?? 0);
      content = (
        <>
          {above > 0 && <div aria-hidden="true" style={{ height: above }} />}
          <Rows rows={rows} from={a} to={b} count={rows.length} heads={heads} itemKey={itemKey} renderRow={renderRow} measureRef={measureRef} />
          {below > 0 && <div aria-hidden="true" style={{ height: below }} />}
        </>
      );
    }
    if (!letters) return <div key="all">{content}</div>;
    return (
      // kitomail (13.12.2026, variant 2): the letter stays in a narrow column beside the rows,
      // covering nothing; the rows run on with a line from the name.
      <section key={letter} role="group" aria-label={letter} data-kito-contact-group="">
        <div aria-hidden data-kito-contact-letter-col=""><span data-kito-contact-letter="">{letter}</span></div>
        <div data-kito-contact-rows="">{content}</div>
      </section>
    );
  });

  return <div ref={root}>{parts}</div>;
}

/** The drawn rows of a section. A row already there is handed on as it is, so scrolling draws only new ones. */
function Rows({ rows, from, to, count, heads, itemKey, renderRow, measureRef }: {
  rows: ContactCard[];
  from: number;
  to: number;
  count: number;
  heads: Set<number>;
  itemKey: (index: number) => string;
  renderRow: (contact: ContactCard, place: KitoContactRowPlace) => ReactElement;
  measureRef: (row: HTMLDivElement | null) => void;
}) {
  const known = useMemo(() => {
    const cache = new Map<number, ReactElement>();
    return (index: number) => {
      let row = cache.get(index);
      if (!row) {
        // In a box without classes: a row carries general ones (flex, items-center), and in Chrome
        // one rule like `.flex + *` anywhere is enough for a row that goes to restyle all others.
        row = <div key={itemKey(index)}>{renderRow(rows[index], { index, count, line: !heads.has(index), measureRef })}</div>;
        cache.set(index, row);
      }
      return row;
    };
  }, [rows, count, heads, itemKey, renderRow, measureRef]);
  const out: ReactElement[] = [];
  for (let index = from; index <= to; index++) out.push(known(index));
  return out;
}
