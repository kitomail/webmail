"use client";

import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Dialog } from "@/components/ui/dialog";
import { KitoCard, KitoRowButton } from "@/components/kitomail/kito-rows";
import {
  datePartOrder, daysInMonth, monthNames, pad2, readDate, todayDate, weekdayNames, wheelName, writeDate, yearRange,
} from "@/lib/kito-wheels";
import { useSettingsStore } from "@/stores/settings-store";

/**
 * kitomail (r8o, 28.12.2026): a date or a time on Android, picked with wheels in a sheet of its
 * own (hooks/use-kito-wheels.ts says why). X leaves everything as it was, the check mark takes it.
 *
 * A wheel is a scrolling list that comes to rest on a row, so the browser does the moving. Hours,
 * minutes, days and months go round: their rows are there several times over, and when the wheel
 * rests it is put back to the middle ones unseen. Which row is chosen is marked on the row itself,
 * not drawn anew by React while it turns.
 *
 * For a screen reader the wheels are not there; each has the browser's own list instead.
 */

/** Height of a row (px); kitomail.css has the same (1z-z230). */
export const KITO_WHEEL_ROW = 46;
/** Rows a wheel that goes round has at least to either side: more than one flick gets. */
const ROUND_ROWS = 100;
/** Without a move for this long the wheel rests (ms). */
const REST_MS = 140;

export interface KitoWheelItem {
  text: string;
  /** Small and grey before the text: the weekday. */
  hint?: string;
}

export const KitoWheel = memo(function KitoWheel({ items, index, onIndex, round = false, name, field }: {
  items: KitoWheelItem[];
  index: number;
  onIndex: (index: number) => void;
  /** The last row is followed by the first. */
  round?: boolean;
  name: string;
  field: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const count = items.length;
  const copies = round ? 2 * Math.ceil(ROUND_ROWS / count) + 1 : 1;
  const middle = ((copies - 1) / 2) * count;
  /** The row marked now, and the index this wheel last told or was told. */
  const marked = useRef(-1);
  const known = useRef(-1);
  const held = useRef(false);
  const frame = useRef(0);
  const rest = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mark = useCallback((row: number) => {
    const list = box.current;
    if (!list) return;
    list.children[marked.current]?.removeAttribute("data-on");
    list.children[row]?.setAttribute("data-on", "");
    marked.current = row;
  }, []);

  // Where the wheel stands when it opens, when the choice changes elsewhere (a screen reader's
  // list) and when it gets other rows (February after January).
  const shownCount = useRef(-1);
  useLayoutEffect(() => {
    const list = box.current;
    if (!list || (known.current === index && shownCount.current === count)) return;
    known.current = index;
    shownCount.current = count;
    list.scrollTop = (middle + index) * KITO_WHEEL_ROW;
    mark(middle + index);
  }, [index, count, middle, mark]);

  useEffect(() => () => {
    if (frame.current) cancelAnimationFrame(frame.current);
    if (rest.current) clearTimeout(rest.current);
  }, []);

  const rowNow = () => {
    const list = box.current;
    if (!list) return marked.current;
    return Math.max(0, Math.min(copies * count - 1, Math.round(list.scrollTop / KITO_WHEEL_ROW)));
  };
  const follow = () => {
    const row = rowNow();
    if (row === marked.current) return;
    mark(row);
    const next = row % count;
    if (next === known.current) return;
    known.current = next;
    onIndex(next);
  };
  const moveTo = (row: number) => {
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    box.current?.scrollTo({ top: row * KITO_WHEEL_ROW, behavior: still ? "auto" : "smooth" });
  };
  const settle = () => {
    rest.current = null;
    const list = box.current;
    if (held.current || !list) return;
    follow();
    const row = marked.current;
    // Stopped between two rows (a jump cuts the browser's own coming to rest short): first onto the row.
    if (Math.abs(list.scrollTop - row * KITO_WHEEL_ROW) > 1) {
      moveTo(row);
      return;
    }
    const home = middle + (row % count);
    if (home === row) return;
    list.scrollTop = home * KITO_WHEEL_ROW;
    mark(home);
  };
  const wait = () => {
    if (rest.current) clearTimeout(rest.current);
    rest.current = setTimeout(settle, REST_MS);
  };
  const onScroll = () => {
    if (!frame.current) frame.current = requestAnimationFrame(() => { frame.current = 0; follow(); });
    wait();
  };
  const onTap = (event: React.MouseEvent) => {
    const row = (event.target as Element).closest<HTMLElement>("[data-row]");
    if (row) moveTo(Number(row.dataset.row));
  };

  return (
    <div data-kito-wheel={field}>
      <div
        ref={box}
        data-kito-wheel-rows=""
        aria-hidden="true"
        tabIndex={-1}
        onScroll={onScroll}
        onClick={onTap}
        onTouchStart={() => { held.current = true; }}
        onTouchEnd={() => { held.current = false; wait(); }}
        onTouchCancel={() => { held.current = false; wait(); }}
      >
        {Array.from({ length: copies * count }, (_, row) => {
          const item = items[row % count];
          return (
            <div key={row} data-row={row}>
              {item.hint && <span>{item.hint}</span>}
              {item.text}
            </div>
          );
        })}
      </div>
      <select className="sr-only" aria-label={name} value={index} onChange={(e) => onIndex(Number(e.target.value))}>
        {items.map((item, i) => <option key={i} value={i}>{item.hint ? `${item.hint} ${item.text}` : item.text}</option>)}
      </select>
    </div>
  );
});

/** The sheet around the wheels: the field's name, X and the check mark. */
function WheelSheet({ isOpen, title, onClose, onSave, onClear, testId, children }: {
  isOpen: boolean;
  title: string;
  onClose: () => void;
  onSave: () => void;
  onClear?: () => void;
  testId: string;
  children: React.ReactNode;
}) {
  const t = useTranslations("contacts.form");
  return (
    <Dialog isOpen={isOpen} onClose={onClose} title={title} sheetSave={{ onSave }} className="kito-wheel-sheet" testId={testId}>
      <div data-kito-page="">
        <div data-kito-wheels="">{children}</div>
        {onClear && (
          <KitoCard>
            <KitoRowButton label={t("remove_entry")} tone="action" onClick={onClear} testId="kito-wheels-clear" />
          </KitoCard>
        )}
      </div>
    </Dialog>
  );
}

const HOURS_24: KitoWheelItem[] = Array.from({ length: 24 }, (_, i) => ({ text: pad2(i) }));
const HOURS_12: KitoWheelItem[] = Array.from({ length: 12 }, (_, i) => ({ text: String(i || 12) }));
const MINUTES: KitoWheelItem[] = Array.from({ length: 60 }, (_, i) => ({ text: pad2(i) }));
/** As formatTimeOfDay writes them. */
const HALVES: KitoWheelItem[] = [{ text: "AM" }, { text: "PM" }];

function readTime(value: string): { hour: number; minute: number } {
  const m = /^(\d{2}):(\d{2})/.exec(value);
  return m ? { hour: Math.min(23, Number(m[1])), minute: Math.min(59, Number(m[2])) } : { hour: new Date().getHours(), minute: 0 };
}

export function KitoTimeSheet({ isOpen, title, value, onClose, onPick }: {
  isOpen: boolean;
  title: string;
  /** "HH:mm" (24-hour). */
  value: string;
  onClose: () => void;
  onPick: (value: string) => void;
}) {
  const locale = useLocale();
  const twelve = useSettingsStore((s) => s.timeFormat) === "12h";
  const [time, setTime] = useState(() => readTime(value));
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setTime(readTime(value));
  }
  const setHour = useCallback((i: number) => setTime((v) => ({ ...v, hour: twelve ? i + (v.hour >= 12 ? 12 : 0) : i })), [twelve]);
  const setMinute = useCallback((minute: number) => setTime((v) => ({ ...v, minute })), []);
  const setHalf = useCallback((i: number) => setTime((v) => ({ ...v, hour: (v.hour % 12) + i * 12 })), []);
  return (
    <WheelSheet isOpen={isOpen} title={title} onClose={onClose} onSave={() => onPick(`${pad2(time.hour)}:${pad2(time.minute)}`)} testId="kito-time-sheet">
      {/* A time reads from left to right in every language. */}
      <div data-kito-wheel-row="time" dir="ltr">
        <KitoWheel field="hour" name={wheelName("hour", locale)} items={twelve ? HOURS_12 : HOURS_24} index={twelve ? time.hour % 12 : time.hour} onIndex={setHour} round />
        <span aria-hidden="true">:</span>
        <KitoWheel field="minute" name={wheelName("minute", locale)} items={MINUTES} index={time.minute} onIndex={setMinute} round />
        {twelve && <KitoWheel field="half" name={wheelName("dayPeriod", locale)} items={HALVES} index={time.hour >= 12 ? 1 : 0} onIndex={setHalf} />}
      </div>
    </WheelSheet>
  );
}

export function KitoDateSheet({ isOpen, title, value, onClose, onPick, onClear }: {
  isOpen: boolean;
  title: string;
  /** "yyyy-MM-dd", or "" for none: the wheels then stand on today. */
  value: string;
  onClose: () => void;
  onPick: (value: string) => void;
  /** Offered where the date may be left empty and one is set. */
  onClear?: () => void;
}) {
  const locale = useLocale();
  // The day stays the one that was turned to: 31 comes back after a month with 30.
  const [date, setDate] = useState(() => readDate(value) ?? todayDate());
  const [wasOpen, setWasOpen] = useState(isOpen);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setDate(readDate(value) ?? todayDate());
  }
  const setDay = useCallback((i: number) => setDate((v) => ({ ...v, day: i + 1 })), []);
  const setMonth = useCallback((i: number) => setDate((v) => ({ ...v, month: i + 1 })), []);
  const { first, last } = useMemo(() => yearRange(readDate(value)?.year ?? todayDate().year, todayDate().year), [value]);
  const setYear = useCallback((i: number) => setDate((v) => ({ ...v, year: first + i })), [first]);

  // The days are written anew for each month passed; that may lag behind the turning wheel.
  const forDays = useDeferredValue(date.year * 12 + date.month - 1);
  const days = useMemo(() => {
    const [year, month] = [Math.floor(forDays / 12), (forDays % 12) + 1];
    return weekdayNames(year, month, locale).map((hint, i): KitoWheelItem => ({ text: String(i + 1), hint }));
  }, [forDays, locale]);
  const months = useMemo(() => monthNames(locale).map((text): KitoWheelItem => ({ text })), [locale]);
  const years = useMemo(() => Array.from({ length: last - first + 1 }, (_, i): KitoWheelItem => ({ text: String(first + i) })), [first, last]);
  const order = useMemo(() => datePartOrder(locale), [locale]);

  const wheel = {
    day: <KitoWheel key="day" field="day" name={wheelName("day", locale)} items={days} index={Math.min(date.day, days.length) - 1} onIndex={setDay} round />,
    month: <KitoWheel key="month" field="month" name={wheelName("month", locale)} items={months} index={date.month - 1} onIndex={setMonth} round />,
    year: <KitoWheel key="year" field="year" name={wheelName("year", locale)} items={years} index={date.year - first} onIndex={setYear} />,
  };
  return (
    <WheelSheet
      isOpen={isOpen}
      title={title}
      onClose={onClose}
      onSave={() => onPick(writeDate({ ...date, day: Math.min(date.day, daysInMonth(date.year, date.month)) }))}
      onClear={value ? onClear : undefined}
      testId="kito-date-sheet"
    >
      <div data-kito-wheel-row="date">{order.map((part) => wheel[part])}</div>
    </WheelSheet>
  );
}
