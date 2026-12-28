"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { KITO_FOOT_AWAY, kitoHeadAway, useCalendarLocale } from "@/components/kitomail/calendar/kito-cal-bridge";
import { leaveKitoYear } from "@/components/kitomail/calendar/kito-cal-form";
import type { KitoCalMonthProps } from "@/components/kitomail/calendar/kito-cal-month";
import { dayKey, monthKey, parseDay, rowIndexAt, rowsBetween, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";
import { KitoCalName } from "@/components/kitomail/calendar/kito-cal-name";
import { keepKitoCalPlace, leaveKitoCalPlace, takeKitoCalPlace, type KitoCalPlace } from "@/components/kitomail/calendar/kito-cal-place";
import { setKitoCalShown } from "@/components/kitomail/calendar/kito-cal-shown";
import { KITO_YEAR_NAME, layoutYears, monthColumns, monthsOfYear, yearColumns, yearDigits, yearStart, type KitoYear } from "@/components/kitomail/calendar/kito-cal-years";
import { useKitoCalToday } from "@/components/kitomail/calendar/use-kito-cal-day";
import { isKitoCalOut } from "@/components/kitomail/calendar/use-kito-cal-near";
import { useKitoCalTextScale } from "@/components/kitomail/calendar/use-kito-cal-own";
import { KITO_CAL_OWN_TOUCH, useKitoCalPress } from "@/components/kitomail/calendar/use-kito-cal-press";

/** Drawn beyond the screen on either side (px), and anew once less than MARGIN of it is left. */
const AHEAD = 1000;
const MARGIN = 300;
/** The head names a year from where its name reaches the head, as in the month's list. */
const NEAR_HEAD = 1;
/** What the bars at the bottom cover (px). */
const FOOT = 110;
/** The list has come to rest when it has not moved for this long (ms). */
const REST_MS = 160;

/**
 * kitomail (r8j, 27.12.2026): the calendar's year. Twelve small months, the years below one
 * another; a tap opens the month in the form it is always shown in. It shows no events and loads
 * none. For Bulwark it is the view "month" (kito-cal-form.ts).
 */
export function KitoCalYear({ shown, focus, selectedDate, onVisibleDateChange }: Pick<KitoCalMonthProps, "focus" | "selectedDate" | "onVisibleDateChange"> & {
  shown: { current: Date | null };
}) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  const { weekStartsOn } = useCalendarLocale();
  const scale = useKitoCalTextScale();
  const today = useKitoCalToday();
  const list = useRef<HTMLDivElement>(null);

  // The month it was opened from; without one, the picked day.
  const [start] = useState(() => shown.current ?? selectedDate);
  const origin = useRef(start);
  const [width, setWidth] = useState(() => window.innerWidth);
  const columns = yearColumns(width, scale);
  const years = useMemo(() => layoutYears(start.getFullYear(), weekStartsOn, columns, scale), [start, weekStartsOn, columns, scale]);
  const last = years[years.length - 1];

  /** What a year stands for in the head and in the view picked next: that month, the picked day, today, or its first day. */
  const dayIn = useRef<(year: number) => Date>(() => start);
  useLayoutEffect(() => {
    dayIn.current = (year) => [origin.current, selectedDate, parseDay(today)].find((day) => day.getFullYear() === year) ?? parseDay(`${year}-01-01`);
  });

  const at = useRef<{ year: number; offset: number; scale: number } | null>(null);
  const height = useRef(0);
  const [drawn, setDrawn] = useState<[number, number]>(() => {
    const index = indexOf(years, start.getFullYear());
    return [Math.max(0, index - 1), Math.min(years.length - 1, index + 1)];
  });
  const drawnNow = useRef(drawn);
  useLayoutEffect(() => {
    drawnNow.current = drawn;
  }, [drawn]);

  const read = useCallback(() => {
    const el = list.current;
    if (!el || isKitoCalOut(el)) return;
    const top = el.scrollTop;
    const block = years[rowIndexAt(years, top + NEAR_HEAD * scale)];
    at.current = { year: block.year, offset: top - yearStart(block, scale), scale };
    shown.current = dayIn.current(block.year);
    setKitoCalShown(shown.current);
    const [a, b] = drawnNow.current;
    const [first, end] = rowsBetween(years, top - MARGIN, top + height.current + MARGIN);
    if (a > first || b < end) setDrawn(rowsBetween(years, top - AHEAD, top + height.current + AHEAD));
  }, [years, scale, shown]);

  // Bulwark hears of the year when the list has come to rest: it draws its whole page anew for it.
  const reported = useRef<string | null>(null);
  const rest = useCallback(() => {
    if (!at.current) return;
    const day = dayIn.current(at.current.year);
    if (reported.current === dayKey(day)) return;
    reported.current = dayKey(day);
    onVisibleDateChange?.(day);
  }, [onVisibleDateChange]);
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

  const lay = useRef({ years, scale });
  useLayoutEffect(() => {
    lay.current = { years, scale };
  });
  const go = useCallback((year: number, offset: number) => {
    const el = list.current;
    const { years: all, scale: s } = lay.current;
    const block = all[indexOf(all, year)];
    at.current = { year: block.year, offset, scale: s };
    if (el) el.scrollTop = yearStart(block, s) + offset;
  }, []);

  // Laid out anew (another font size, the phone turned): the same year again, before anything is painted.
  useLayoutEffect(() => {
    const place = at.current;
    if (!place) return;
    go(place.year, place.offset * (scale / place.scale));
    read();
  }, [years, scale, go, read]);

  // Navigation (Today, an event just saved) shows its month.
  const bars = useRef(false);
  const started = useRef(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    height.current = roomIn(el);
    const opening = !started.current;
    started.current = true;
    const target = opening ? start : focus.date;
    origin.current = target;
    const { years: all, scale: s } = lay.current;
    const block = all[indexOf(all, target.getFullYear())];
    const month = block.months[target.getMonth()];
    if (opening) {
      const place = takeKitoCalPlace("year");
      if (place && (place.exact || place.shown.includes(monthKey(target)))) {
        bars.current = place.away;
        go(Number(place.month.slice(0, 4)), place.offset);
        read();
        return;
      }
    } else if (block.top + month.top >= el.scrollTop && block.top + month.bottom <= el.scrollTop + height.current - FOOT) {
      return;
    }
    // From the start of its year; further when the month would be behind the bars.
    go(block.year, Math.max(0, month.bottom - KITO_YEAR_NAME * s - Math.max(month.bottom - month.top, height.current - FOOT)));
    read();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a navigation is a new nonce; the rest is read as it is then
  }, [focus.nonce]);

  // Whatever comes after the year, Back finds it at the same place.
  useLayoutEffect(() => () => {
    const place = at.current;
    if (!place) return;
    const { years: all, scale: s } = lay.current;
    const top = yearStart(all[indexOf(all, place.year)], s) + place.offset;
    const [a, b] = rowsBetween(all, top, top + height.current);
    const left: KitoCalPlace = {
      view: "year",
      month: monthsOfYear(place.year)[0],
      offset: place.offset,
      shown: all.slice(a, b + 1).flatMap(({ year }) => monthsOfYear(year)),
      away: document.body.hasAttribute(KITO_FOOT_AWAY),
    };
    leaveKitoCalPlace(left);
  }, []);

  // As in the month's list: the bars as they were, and Bulwark told once it has forgotten the view before.
  useEffect(() => {
    if (bars.current && list.current) kitoHeadAway(list.current);
    bars.current = false;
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
      height.current = roomIn(el);
      if (el.clientWidth > 0) setWidth(el.clientWidth);
      // There again (after printing): where it was.
      if (out && at.current) go(at.current.year, at.current.offset);
      out = false;
      read();
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [go, read]);

  useKitoCalPress(list, {
    onTap: (target) => {
      const month = target.closest<HTMLElement>("[data-kito-kal-jahrmonat]")?.dataset.kitoKalJahrmonat;
      if (!month) return;
      keepKitoCalPlace(null);
      shown.current = parseDay(`${month}-01`);
      leaveKitoYear();
    },
  });

  const names = useMemo<YearNames>(() => {
    const month = new Intl.DateTimeFormat(locale, { month: "long" });
    const full = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" });
    const year = new Intl.DateTimeFormat(locale, { year: "numeric" });
    return { month: (date) => month.format(date), full: (date) => full.format(date), year: (date) => year.format(date) };
  }, [locale]);

  return (
    <div
      ref={list}
      data-kito-kal-monat="year"
      role="group"
      aria-label={t("views.kito_month_year")}
      className="min-h-0 flex-1 overflow-y-auto"
      style={{ "--kal-t": scale, "--kal-na": `${KITO_YEAR_NAME * scale}px`, "--kal-sp": columns, "--kal-jz": `${yearDigits(width, columns, scale)}px` } as CSSProperties}
      onScroll={onScroll}
      {...KITO_CAL_OWN_TOUCH}
    >
      <div data-kito-kal-laenge="" style={{ height: last.top + last.height }}>
        {years.slice(drawn[0], drawn[1] + 1).map(({ year, top }) => (
          <YearBlock
            key={year}
            year={year}
            top={top}
            today={today.startsWith(`${year}-`) ? today : undefined}
            weekStartsOn={weekStartsOn}
            names={names}
          />
        ))}
      </div>
    </div>
  );
}

/** Its index in the list; a year further away is the first or the last one. */
function indexOf(years: KitoYear[], year: number): number {
  return Math.min(years.length - 1, Math.max(0, year - years[0].year));
}

/** The height of what is to be seen below the head. */
function roomIn(el: HTMLElement): number {
  return Math.max(0, el.clientHeight - parseFloat(getComputedStyle(el).paddingTop || "0"));
}

interface YearNames {
  month: (date: Date) => string;
  full: (date: Date) => string;
  year: (date: Date) => string;
}

/** One year. Its numbers are text for the eye only; a month is read out by its name. */
const YearBlock = memo(function YearBlock({ year, top, today, weekStartsOn, names }: {
  year: number;
  top: number;
  /** yyyy-MM-dd, when today is in this year. */
  today?: string;
  weekStartsOn: WeekStart;
  names: YearNames;
}) {
  return (
    <section data-kito-kal-jahr={year} style={{ top }}>
      <KitoCalName of={String(year)}>{names.year(new Date(year, 0, 1))}</KitoCalName>
      <div>
        {monthsOfYear(year).map((key, month) => {
          const first = new Date(year, month, 1);
          const day = today?.startsWith(key) ? Number(today.slice(8)) : undefined;
          return (
            <button key={key} type="button" data-kito-kal-jahrmonat={key} aria-label={names.full(first)} aria-current={day ? "date" : undefined}>
              <b>{names.month(first)}</b>
              <span aria-hidden="true">
                {monthColumns(year, month, weekStartsOn).map((numbers, column) => {
                  const weekday = (weekStartsOn + column) % 7;
                  const week = day ? numbers.indexOf(day) : -1;
                  return (
                    <i key={weekday} data-frei={weekday === 0 || weekday === 6 ? "" : undefined}>
                      {week < 0 ? numbers.join("\n") : (
                        <>
                          {numbers.slice(0, week).map((number) => `${number}\n`).join("")}
                          <em>{day}</em>
                          {numbers.slice(week + 1).map((number) => `\n${number}`).join("")}
                        </>
                      )}
                    </i>
                  );
                })}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
});
