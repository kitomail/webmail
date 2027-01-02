"use client";

import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactElement, type ReactNode, type Ref } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { ContactCard } from "@/lib/jmap/types";
import {
  KITO_CONTACT_OVERSCAN, contactScrollerOf, contactRowShape, kitoContactRange, observeShownRect,
  type ContactVirtualizer, type KitoContactRowPlace, type KitoContactWindowHandle,
} from "./kito-contact-window";

/** Until the first row and letter are measured (px). */
const ROW_GUESS = 65;
const LETTER_GUESS = 21;

/**
 * Rows measured so far, by what makes a row taller (contactRowShape): all rows of a shape are
 * equally tall. They may outlive a list; a drawn row is measured all the same.
 */
const heights = new Map<string, number>();

/**
 * kitomail (r9h, 01.01.2027, wider layout): of the contacts, only the rows on screen and a few
 * around them are on the page, as on the phone since r7s. All of them at once (1,831 contacts,
 * 123,000 px, 12,700 elements) kept Safari busy for seconds and made the list stutter.
 *
 * The markup and the look are Bulwark's: a section per letter with its sticky head, the rows
 * below. A section is as tall as with all its rows; those not drawn are empty boxes.
 *
 * The row that takes Tab and holds the focus (`keep`) is always drawn, wherever the list is
 * scrolled to: the keyboard finds the list, and the arrow keys go on from it.
 */
export function KitoContactWindowWide({ sections, letters, density, keep, renderRow, ref }: {
  sections: { letter: string; items: ContactCard[] }[];
  /** Whether each section shows its letter; else there is one section without. */
  letters: boolean;
  density: string;
  keep: string | null;
  renderRow: (contact: ContactCard, place: KitoContactRowPlace) => ReactElement;
  ref?: Ref<KitoContactWindowHandle>;
}) {
  const root = useRef<HTMLDivElement>(null);
  // A letter's head, and the margin between two rows (kitomail.css gives them one).
  const head = useRef(LETTER_GUESS);
  const space = useRef(0);

  const { rows, heads } = useMemo(() => {
    const all: ContactCard[] = [];
    const starts = new Set<number>();
    for (const { items } of sections) {
      starts.add(all.length);
      for (const contact of items) all.push(contact);
    }
    return { rows: all, heads: starts };
  }, [sections]);
  const shapes = useMemo(() => rows.map((contact) => contactRowShape(contact, density)), [rows, density]);
  // One row of each shape not measured yet: drawn unseen, and gone before the next picture. So
  // every row has its place from the start, and the list its length. Once the list is to be seen:
  // the page comes up hidden while its parts are loaded, and nothing has a height then.
  const [shown, setShown] = useState(false);
  const [tried, setTried] = useState<ReadonlySet<string>>(() => new Set());
  const samples = useMemo(() => {
    const first = new Map<string, number>();
    if (shown) shapes.forEach((shape, index) => { if (!heights.has(shape) && !tried.has(shape) && !first.has(shape)) first.set(shape, index); });
    return [...first.values()];
  }, [shapes, tried, shown]);
  const observeRect = useCallback((instance: ContactVirtualizer, onRect: (rect: { width: number; height: number }) => void) => (
    observeShownRect(instance, (rect) => { setShown(true); onRect(rect); })
  ), []);

  /** What stands above a section's first row: its letter, and the margin below the section before. */
  const above = useCallback(
    (index: number) => (letters && heads.has(index) ? head.current + (index > 0 ? space.current : 0) : 0),
    [letters, heads],
  );
  const estimateSize = useCallback(
    (index: number) => (heights.get(shapes[index]) ?? ROW_GUESS) + space.current + above(index),
    [shapes, above],
  );

  const measureElement = useCallback((row: HTMLDivElement, entry: ResizeObserverEntry | undefined, instance: ContactVirtualizer) => {
    const index = instance.indexFromElement(row);
    const placed = instance.measurementsCache[index];
    const height = entry?.borderBoxSize?.[0]?.blockSize ?? row.getBoundingClientRect().height;
    // Hidden (another Pro tab): the known height stands.
    if (!(height > 0)) return placed?.size ?? ROW_GUESS;
    if (shapes[index]) heights.set(shapes[index], height);
    const size = height + space.current + above(index);
    // As in Mail (lib/virtual-row-measure.ts): a height that matches the guess is kept too.
    if (placed && placed.size === size && !instance.itemSizeCache.has(placed.key)) instance.itemSizeCache.set(placed.key, size);
    return size;
  }, [shapes, above]);

  const [height] = useState(() => (typeof window === "undefined" ? 0 : window.innerHeight));
  const [margin, setMargin] = useState(0);
  // A contact that becomes its letter's first (searching) has the letter above it from then on:
  // another key, so it is measured as such.
  const itemKey = useCallback((index: number) => `${index === 0 ? "top:" : heads.has(index) ? "first:" : ""}${rows[index]?.id ?? index}`, [rows, heads]);

  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: rows.length,
    getScrollElement: () => contactScrollerOf(root.current),
    estimateSize,
    getItemKey: itemKey,
    overscan: KITO_CONTACT_OVERSCAN,
    rangeExtractor: kitoContactRange,
    scrollMargin: margin,
    initialRect: { width: 0, height },
    observeElementRect: observeRect,
    measureElement,
  });
  const measureRef = virtualizer.measureElement;

  // Before the first picture: what the styles make of a row, a letter and the room between rows.
  // And where the rows start (the line about duplicates above them comes and goes).
  useLayoutEffect(() => {
    const list = contactScrollerOf(root.current);
    const box = root.current;
    let found = false;
    if (box && samples.length > 0) {
      box.querySelectorAll<HTMLElement>("[data-kito-samples] > div").forEach((sample) => {
        const height = sample.querySelector("[data-contact-id]")?.getBoundingClientRect().height ?? 0;
        if (height > 0) { heights.set(shapes[Number(sample.dataset.sample)], height); found = true; }
      });
      // Once each.
      setTried((known) => new Set([...known, ...samples.map((index) => shapes[index])]));
    }
    if (!list || !box || list.clientHeight === 0) return;
    const row = box.querySelector<HTMLElement>("[data-contact-id]");
    const letter = box.querySelector<HTMLElement>("[data-kito-letter]");
    const between = row ? Math.max(parseFloat(getComputedStyle(row).marginTop) || 0, parseFloat(getComputedStyle(row).marginBottom) || 0) : space.current;
    const tall = letter?.getBoundingClientRect().height || head.current;
    if (found || Math.abs(between - space.current) > 0.01 || Math.abs(tall - head.current) > 0.01) {
      space.current = between;
      head.current = tall;
      virtualizer.measure();
    }
    const top = box.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    setMargin((known) => (Math.abs(known - top) < 1 ? known : top));
  }, [renderRow, virtualizer, shapes, samples, shown]);

  useImperativeHandle(ref, () => ({
    reveal: (contactId) => {
      const index = rows.findIndex((contact) => contact.id === contactId);
      // In the middle, clear of the letter that sticks to the top - as the browser does with a row
      // that takes the focus from out of sight.
      if (index >= 0) virtualizer.scrollToIndex(index, { align: "center" });
    },
  }), [rows, virtualizer]);

  const drawn = virtualizer.getVirtualItems();
  const from = drawn[0]?.index ?? 0;
  const to = drawn.length > 0 ? drawn[drawn.length - 1].index : -1;
  const kept = useMemo(() => (keep ? rows.findIndex((contact) => contact.id === keep) : -1), [keep, rows]);
  const place = virtualizer.measurementsCache;

  // A row already there is handed on as it is, so scrolling draws only new ones.
  const draw = useMemo(() => {
    const cache = new Map<number, ReactElement>();
    return (index: number) => {
      let row = cache.get(index);
      if (!row) {
        // In a box without classes, as on the phone: one rule like `.flex + *` is enough in Chrome
        // for a row that goes to restyle all others.
        row = <div key={itemKey(index)}>{renderRow(rows[index], { index, count: rows.length, line: false, measureRef })}</div>;
        cache.set(index, row);
      }
      return row;
    };
  }, [rows, itemKey, renderRow, measureRef]);
  /** The room of the rows from `a` to `b`, both included. */
  const room = (a: number, b: number) => (b < a ? 0 : (place[b]?.end ?? 0) - (place[a]?.start ?? 0) - above(a));
  const empty = (key: string, height: number) => (height > 0 ? <div key={key} aria-hidden="true" style={{ height }} /> : null);

  let start = 0;
  const parts = sections.map(({ letter, items }) => {
    const first = start;
    const last = first + items.length - 1;
    start += items.length;
    const a = Math.max(from, first);
    const b = Math.min(to, last);
    const content: ReactNode[] = [];
    // The rows on screen and the one kept, in their order, with the empty boxes between them.
    const runs: [number, number][] = a <= b ? [[a, b]] : [];
    if (kept >= first && kept <= last && !(kept >= a && kept <= b)) {
      if (runs.length > 0 && kept < a) runs.unshift([kept, kept]);
      else runs.push([kept, kept]);
    }
    let next = first;
    for (const [x, y] of runs) {
      // Between two rows both margins count once more than where rows follow each other.
      content.push(empty(`before-${x}`, room(next, x - 1) - (next > first && x > next ? space.current : 0)));
      for (let index = x; index <= y; index++) content.push(draw(index));
      next = y + 1;
    }
    content.push(empty("after", room(next, last) + (runs.length === 0 ? space.current : 0)));
    if (!letters) return <div key="all">{content}</div>;
    return (
      <section key={letter} role="group" aria-label={letter}>
        <div aria-hidden data-contact-letter="" data-kito-letter="" className="sticky top-0 z-10 px-4 py-0.5 bg-background/90 backdrop-blur-sm text-2xs font-medium text-muted-foreground">
          {letter}
        </div>
        {content}
      </section>
    );
  });

  return (
    <div ref={root}>
      {samples.length > 0 && (
        <div data-kito-samples="" aria-hidden="true" inert className="invisible absolute inset-x-0 h-0 overflow-hidden">
          {samples.map((index) => (
            <div key={shapes[index]} data-sample={index}>{renderRow(rows[index], { index, count: rows.length, line: false, measureRef: noMeasure })}</div>
          ))}
        </div>
      )}
      {parts}
    </div>
  );
}

function noMeasure() {}
