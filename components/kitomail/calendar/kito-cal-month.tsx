"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { addDays, startOfMonth } from "date-fns";
import {
  BulwarkCalendarMonthView,
  KITO_FOOT_AWAY,
  kitoHeadAway,
  useCalendarLocale,
  type CalendarMonthViewProps,
} from "@/components/kitomail/calendar/kito-cal-bridge";
import { useKitoMonthForm } from "@/components/kitomail/calendar/kito-cal-form";
import { daysBetween, liftBar } from "@/components/kitomail/calendar/kito-cal-lift";
import { KitoCalMonthList } from "@/components/kitomail/calendar/kito-cal-month-list";
import {
  byWeek,
  dayKey,
  indexOfMonth,
  layoutMonths,
  monthKey,
  monthStart,
  parseDay,
  rowIndexAt,
  rowsBetween,
  rowsOfMonths,
  type KitoMonth,
  type KitoMonthSize,
} from "@/components/kitomail/calendar/kito-cal-months";
import { setKitoCalShown } from "@/components/kitomail/calendar/kito-cal-shown";
import { KitoCalName } from "@/components/kitomail/calendar/kito-cal-name";
import { keepKitoCalPlace, kitoCalFormMonth, leaveKitoCalPlace, takeKitoCalPlace, type KitoCalPlace } from "@/components/kitomail/calendar/kito-cal-place";
import { KitoCalYear } from "@/components/kitomail/calendar/kito-cal-year";
import { KitoCalWeek, type KitoWeekData } from "@/components/kitomail/calendar/kito-cal-week";
import { useKitoCalToday } from "@/components/kitomail/calendar/use-kito-cal-day";
import { useKitoCalMove } from "@/components/kitomail/calendar/use-kito-cal-move";
import { daysOf, useKitoCalEvents, useKitoCalItems, useKitoCalTasks, widenWindow } from "@/components/kitomail/calendar/use-kito-cal-events";
import { isKitoCalOut } from "@/components/kitomail/calendar/use-kito-cal-near";
import { useKitoCalOwn, useKitoCalTextScale } from "@/components/kitomail/calendar/use-kito-cal-own";
import { KITO_CAL_OWN_TOUCH, useKitoCalPress } from "@/components/kitomail/calendar/use-kito-cal-press";

export interface KitoCalMonthProps extends CalendarMonthViewProps {
  /** A new event on that day, at the time a new event gets there (long press). */
  onCreateAtTime?: (start: Date) => void;
  /** Go to a day further away than Bulwark's window of days reaches. */
  onJump?: (date: Date) => void;
}

/** The heights the stylesheet draws (px, at the normal font size): the month's name and a week. */
const NAME_HEIGHT = 46;
const WEEK_HEIGHT = 104;
/**
 * Drawn beyond the screen on either side (px): enough for a few swipes. More is drawn when the list
 * has come to rest, or when less than MARGIN is left: every week put on the page makes the browser
 * look through the whole stylesheet again, so none is while the finger moves.
 */
const AHEAD = 1600;
const MARGIN = 400;
/**
 * The head names a month from where its name reaches the head with the pill there. The same place
 * counts with the pill away: the name would change to and fro as the pill comes and goes.
 */
const NEAR_HEAD = 1;
/** Nearer than this to the first or last month, the list is laid out around the month on screen again. */
const EDGE = 3;
/** What the bars at the bottom cover (px). */
const FOOT = 110;
/** The list has come to rest when it has not moved for this long (ms). */
const REST_MS = 160;

/**
 * kitomail (r8a, 26.12.2026): the calendar's month. On the phone in Mizu the block's own, anywhere
 * else Bulwark's as it is. calendar-app.tsx imports it as CalendarMonthView.
 */
export function KitoCalMonth({ onCreateAtTime, onJump, ...props }: KitoCalMonthProps) {
  const own = useKitoCalOwn();
  const form = useKitoMonthForm();
  // The month on screen, for the other form when that is picked.
  const shown = kitoCalFormMonth;
  useLayoutEffect(() => () => { kitoCalFormMonth.current = null; }, []);
  if (!props.isMobile || !own) return <BulwarkCalendarMonthView {...props} />;
  if (form === "year") return <KitoCalYear {...props} shown={shown} />;
  const all = { ...props, onCreateAtTime, onJump };
  if (form === "list") return <KitoCalMonthList {...all} shown={shown} />;
  return <KitoCalMonthScroll {...all} shown={shown} />;
}

/**
 * Months below one another, scrolled as the system scrolls. A tap opens the day, a long press makes
 * an event there, or (r8i, 27.12.2026) lifts the event under the finger, which takes it to another
 * day. A week's place does not depend on its events, so only the weeks near the screen are
 * drawn, one at a time as they come, and none ever moves.
 */
function KitoCalMonthScroll({
  shown,
  focus,
  selectedDate,
  events,
  calendars,
  tasks,
  rangeStart,
  rangeEnd,
  windowKey,
  onExtendStart,
  onExtendEnd,
  isLoading = false,
  onVisibleDateChange,
  onSelectDate,
  onCreateAtTime,
  onJump,
  currentUserEmails,
  recentEventId,
  canEditEvent,
  onMoveEvent,
}: KitoCalMonthProps & { shown: { current: Date | null } }) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const { weekStartsOn } = useCalendarLocale();
  const scale = useKitoCalTextScale();
  const today = useKitoCalToday();
  const list = useRef<HTMLDivElement>(null);

  const size = useMemo<KitoMonthSize>(
    () => ({ name: Math.round(NAME_HEIGHT * scale), week: Math.round(WEEK_HEIGHT * scale) }),
    [scale],
  );
  // Another form was on screen until now: this one starts with its month. From another view (r8c) with the day picked there.
  const [start] = useState(() => {
    const day = shown.current ?? selectedDate;
    return monthKey(day) !== monthKey(focus.date) ? day : focus.date;
  });
  const [middle, setMiddle] = useState(() => startOfMonth(start));
  const months = useMemo(() => layoutMonths(middle, weekStartsOn, size), [middle, weekStartsOn, size]);
  const rows = useMemo(() => rowsOfMonths(months, size), [months, size]);
  const length = months[months.length - 1].top + months[months.length - 1].height;

  // Where the list is: the month at the head and the distance from its start.
  const at = useRef<{ month: string; offset: number; week: number } | null>(null);
  const need = useRef<(from: string, to: string) => void>(() => {});
  const [drawn, setDrawn] = useState<[number, number]>(() => {
    const top = months[Math.max(0, indexOfMonth(months, start))].top;
    return rowsBetween(rows, top - AHEAD, top + 2 * AHEAD);
  });
  const lines = rows.slice(Math.min(drawn[0], rows.length - 1), drawn[1] + 1);
  // The month the list came to rest at: it, the one before and the next two are to have their events.
  const [settled, setSettled] = useState(() => monthKey(start));
  const around = Math.max(0, months.findIndex((month) => month.key === settled));
  const from = dayKey(months[Math.max(0, around - 1)].weeks[0]);
  const to = lastDay(months[Math.min(months.length - 1, around + 2)]);

  const inView = useCallback(() => {
    const el = list.current;
    if (!el) return 0;
    return Math.max(0, el.clientHeight - parseFloat(getComputedStyle(el).paddingTop || "0"));
  }, []);

  const height = useRef(0);
  const drawnNow = useRef(drawn);
  useLayoutEffect(() => {
    drawnNow.current = drawn;
  }, [drawn]);
  /** Draws the rows around `top` unless `margin` of them are there on both sides. */
  const draw = useCallback((top: number, margin: number) => {
    const [a, b] = drawnNow.current;
    const [first, last] = rowsBetween(rows, top - margin, top + height.current + margin);
    if (a > first || b < last || b >= rows.length) setDrawn(rowsBetween(rows, top - AHEAD, top + height.current + AHEAD));
  }, [rows]);
  const visible = useRef("");
  // While the list moves only what the finger needs happens: the months ahead are drawn and the head
  // names the month. Bulwark hears of it, and loads what is further away, when it has come to rest.
  const read = useCallback(() => {
    const el = list.current;
    if (!el || isKitoCalOut(el)) return;
    const top = el.scrollTop;
    const index = rowIndexAt(months, top + NEAR_HEAD * scale);
    const month = months[index];
    at.current = { month: month.key, offset: top - monthStart(month, size), week: size.week };
    shown.current = month.first;
    setKitoCalShown(month.first);
    draw(top, MARGIN);
    if (index < EDGE || index >= months.length - EDGE) setMiddle(month.first);
    const [a, b] = rowsBetween(months, top, top + height.current);
    const pair = `${months[a].key} ${months[b].key}`;
    if (pair === visible.current) return;
    visible.current = pair;
    need.current(dayKey(months[a].weeks[0]), lastDay(months[b]));
  }, [months, size, scale, shown, draw]);

  const reported = useRef<string | null>(null);
  const rest = useCallback(() => {
    const place = at.current;
    if (!place) return;
    if (reported.current !== place.month) {
      reported.current = place.month;
      onVisibleDateChange?.(parseDay(`${place.month}-01`));
    }
    if (list.current && !isKitoCalOut(list.current)) draw(list.current.scrollTop, AHEAD / 2);
    setSettled(place.month);
    const index = Math.max(0, months.findIndex((month) => month.key === place.month));
    need.current(dayKey(months[Math.max(0, index - 1)].weeks[0]), lastDay(months[Math.min(months.length - 1, index + 2)]));
  }, [months, draw, onVisibleDateChange]);

  const latestRest = useRef(rest);
  useEffect(() => {
    latestRest.current = rest;
  }, [rest]);

  const frame = useRef<number | null>(null);
  const still = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScroll = useCallback(() => {
    frame.current ??= requestAnimationFrame(() => {
      frame.current = null;
      read();
    });
    if (still.current) clearTimeout(still.current);
    still.current = setTimeout(() => {
      still.current = null;
      latestRest.current();
    }, REST_MS);
  }, [read]);
  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    if (still.current) clearTimeout(still.current);
    setKitoCalShown(null);
  }, []);

  // Laid out anew (another font size, the edge of the list): the same place again.
  useLayoutEffect(() => {
    const el = list.current;
    const place = at.current;
    const month = place && months.find((m) => m.key === place.month);
    if (!el || !month) return;
    el.scrollTop = monthStart(month, size) + place.offset * (size.week / place.week);
    // Its weeks are drawn before anything is painted.
    read();
  }, [months, size, read]);

  // Navigation (Today, a day picked in the sidebar, an event just saved) shows its day.
  const ownJump = useRef(false);
  const lay = useRef({ months, size });
  useLayoutEffect(() => {
    lay.current = { months, size };
  });
  const bars = useRef(false);
  const started = useRef(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    height.current = inView();
    const { months: all, size: s } = lay.current;
    const opening = !started.current;
    started.current = true;
    const target = opening ? start : focus.date;
    const key = monthKey(target);
    const go = (month: string, offset: number) => {
      at.current = { month, offset, week: s.week };
      const block = all.find((m) => m.key === month);
      if (block) el.scrollTop = monthStart(block, s) + offset;
      else setMiddle(startOfMonth(parseDay(`${month}-01`)));
    };
    if (opening) {
      const place = takeKitoCalPlace("titles");
      if (place && (place.exact || place.shown.includes(key))) {
        bars.current = place.away;
        go(place.month, place.offset);
        if (all.some((m) => m.key === place.month)) read();
        return;
      }
    } else if (ownJump.current) {
      ownJump.current = false;
      return;
    }
    // Under the head from its first week; further when the day would be behind the bars.
    const month = all.find((m) => m.key === key);
    const week = month ? month.weeks.filter((w) => w <= target).length - 1 : 0;
    const bottom = s.name + (week + 1) * s.week;
    const offset = Math.max(0, bottom - s.name - 1 - Math.max(s.week, height.current - FOOT));
    const now = at.current;
    if (!opening && month && now?.month === key) {
      const top = el.scrollTop;
      if (month.top + bottom - s.week >= top && month.top + bottom <= top + height.current - FOOT) return;
    }
    go(key, offset);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a navigation is a new nonce; the rest is read as it is then
  }, [focus.nonce]);

  const placeNow = useCallback((): KitoCalPlace | null => {
    if (!at.current) return null;
    const { months: all, size: s } = lay.current;
    const month = all.find((m) => m.key === at.current?.month);
    if (!month) return null;
    const top = monthStart(month, s) + at.current.offset;
    const [a, b] = rowsBetween(all, top, top + height.current);
    return {
      view: "titles",
      month: month.key,
      offset: at.current.offset,
      shown: all.slice(a, b + 1).map(({ key }) => key),
      away: document.body.hasAttribute(KITO_FOOT_AWAY),
    };
  }, []);
  // r8i: whatever comes after the month, Back finds it at the same place.
  useLayoutEffect(() => () => {
    const place = placeNow();
    if (place) leaveKitoCalPlace(place);
  }, [placeNow]);

  // Back from a day with the bars away: they are still away. After the head has put them back for the new view.
  useEffect(() => {
    if (bars.current && list.current) kitoHeadAway(list.current);
    bars.current = false;
    // Bulwark forgets the day on screen with every new view: it is told once that is done.
    const timer = setTimeout(() => {
      reported.current = null;
      latestRest.current();
    });
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    let out = false;
    const measure = () => {
      if (isKitoCalOut(el)) {
        out = true;
        return;
      }
      height.current = inView();
      // There again: where it was.
      const place = out ? at.current : null;
      const month = place && lay.current.months.find((m) => m.key === place.month);
      if (place && month) el.scrollTop = monthStart(month, lay.current.size) + place.offset;
      out = false;
      read();
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [inView, read]);

  // The days on screen need their events: Bulwark widens its window of days, or starts one here where that ends.
  useEffect(() => {
    // Asked once for this window: asked again before it has grown, it would grow twice as far.
    let asked = false;
    need.current = (wantedFrom, wantedTo) => {
      if (isLoading || asked) return;
      const before = wantedFrom < dayKey(rangeStart);
      const after = wantedTo > dayKey(rangeEnd);
      if (!before && !after) return;
      asked = true;
      widenWindow({ windowKey, rangeStart, rangeEnd, from: wantedFrom, to: wantedTo, onExtendStart, onExtendEnd });
      const month = shown.current;
      if (!month || !onJump || ownJump.current || !((before && !onExtendStart) || (after && !onExtendEnd))) return;
      ownJump.current = true;
      onJump(monthKey(month) === today.slice(0, 7) ? parseDay(today) : month);
    };
    // Loaded, or a new window: what is still missing, unless the list is moving.
    if (!still.current) rest();
  }, [windowKey, rangeStart, rangeEnd, isLoading, onExtendStart, onExtendEnd, onJump, shown, today, rest]);

  const loadedEvents = useKitoCalEvents(events, isLoading, from, to);
  const items = useKitoCalItems(loadedEvents);
  const weekEvents = useMemo(() => byWeek(items, weekStartsOn), [items, weekStartsOn]);
  // Over all days Bulwark holds: scrolling on does not work them out anew.
  const dayTasks = useKitoCalTasks(tasks, from < dayKey(rangeStart) ? from : dayKey(rangeStart), to > dayKey(rangeEnd) ? to : dayKey(rangeEnd));
  const calendarMap = useMemo(() => new Map(calendars.map((calendar) => [calendar.id, calendar])), [calendars]);
  const fullDate = useFullDate();
  const emails = currentUserEmails ?? NO_EMAILS;
  const data = useMemo<KitoWeekData>(
    () => ({ form: "titles", today, events: weekEvents, tasks: dayTasks, calendars: calendarMap, emails, recentEventId, fullDate }),
    [today, weekEvents, dayTasks, calendarMap, emails, recentEventId, fullDate],
  );

  const names = useMemo(() => {
    const month = new Intl.DateTimeFormat(locale, { month: "long" });
    const withYear = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    return (date: Date) => (date.getFullYear() === Number(today.slice(0, 4)) ? month : withYear).format(date);
  }, [locale, today]);

  const move = useKitoCalMove({ canEditEvent, onMoveEvent, currentUserEmails });
  const dayOf = (target: Element) => target.closest<HTMLElement>("[data-kito-kal-tag]")?.dataset.kitoKalTag;
  useKitoCalPress(list, {
    onTap: (target) => {
      const day = dayOf(target);
      const place = placeNow();
      if (!day || !place) return;
      keepKitoCalPlace(place);
      onSelectDate(parseDay(day));
    },
    lifts: !!move,
    onPress: (onCreateAtTime || move) && ((target, point) => {
      const day = dayOf(target);
      const el = list.current;
      if (!day || !el) return;
      const bar = move && barAt(target, point);
      const event = bar && loadedEvents.find(({ id }) => id === bar.dataset.termin);
      if (bar && event) {
        const days = daysOf(event);
        if (!days || !move.canMove(event)) return;
        return liftBar({
          view: el,
          scrolls: true,
          bar,
          id: event.id,
          title: bar.textContent ?? "",
          day,
          dayAt: ({ x, y }) => {
            for (const under of document.elementsFromPoint(x, y)) if (el.contains(under)) return dayOf(under);
          },
          lastsDays: { before: daysBetween(dayKey(days.startDay), day), after: daysBetween(day, dayKey(days.endDay)) },
          onDrop: (count) => move.move(event, count, 0),
        }, point);
      }
      onCreateAtTime?.(parseDay(day));
    }),
  });

  return (
    <div
      ref={list}
      data-kito-kal-monat="titles"
      role="group"
      aria-label={t("views.month")}
      className="min-h-0 flex-1 overflow-y-auto"
      style={{ "--kal-t": scale, "--kal-wo": `${size.week}px`, "--kal-na": `${size.name}px` } as CSSProperties}
      onScroll={onScroll}
      {...KITO_CAL_OWN_TOUCH}
    >
      <div data-kito-kal-laenge="" style={{ height: length }}>
        {lines.map((row) => (row.week
          ? <KitoCalWeek key={row.key} first={row.week} month={row.month.key} data={data} top={row.top} />
          : <KitoCalName key={row.key} of={row.month.key} top={row.top}>{names(row.month.first)}</KitoCalName>
        ))}
      </div>
    </div>
  );
}

const NO_EMAILS: string[] = [];
/** A bar is 16 px high: a finger this near it means it (px). */
const NEAR_BAR = 3;

/** The event's bar under the finger; the bars themselves let every touch through to their day. */
function barAt(target: Element, { x, y }: { x: number; y: number }): HTMLElement | undefined {
  const bars = target.closest("[data-kito-kal-woche]")?.querySelectorAll<HTMLElement>("[data-termin]") ?? [];
  let best: { bar: HTMLElement; off: number } | undefined;
  for (const bar of bars) {
    const box = bar.getBoundingClientRect();
    const off = Math.max(box.top - y, y - box.bottom, 0);
    if (x >= box.left && x <= box.right && off <= NEAR_BAR && (!best || off < best.off)) best = { bar, off };
  }
  return best?.bar;
}

function lastDay(month: KitoMonth): string {
  return dayKey(addDays(month.weeks[month.weeks.length - 1], 6));
}

/** "Tuesday, 12 January 2027" in the user's language: a day's name for screen readers. */
function useFullDate(): (day: Date) => string {
  const locale = useLocale();
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    return (day: Date) => format.format(day);
  }, [locale]);
}
