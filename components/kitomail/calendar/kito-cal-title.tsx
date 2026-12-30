"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * kitomail (r8y, 30.12.2026): the month and its year in the calendar's head, in one line. The year
 * is always there: where the line is too short for the month's whole name (a narrow phone, a long
 * language), the month is the shorter one. Before, the year went.
 */
export function KitoCalTitle({ date, locale }: { date: Date; locale: string }) {
  const names = useMemo(() => {
    const long = new Intl.DateTimeFormat(locale, { month: "long" });
    const year = new Intl.DateTimeFormat(locale, { year: "numeric" });
    const withYear = new Intl.DateTimeFormat(locale, { month: "short", year: "numeric" });
    const alone = new Intl.DateTimeFormat(locale, { month: "short" });
    return {
      long: (day: Date) => long.format(day),
      year: (day: Date) => year.format(day),
      // As it is written beside a year ("Sept."). Where that is a number (9月), as it is alone.
      short: (day: Date) => {
        const beside = withYear.formatToParts(day).find((part) => part.type === "month")?.value ?? "";
        return /\p{L}/u.test(beside) ? beside : alone.format(day);
      },
    };
  }, [locale]);
  const month = names.long(date);
  const line = useRef<HTMLSpanElement>(null);
  const name = useRef<HTMLSpanElement>(null);
  const [room, setRoom] = useState(0);
  // The name that turned out too long, and for how much room; another name or more room starts anew.
  const [tooLong, setTooLong] = useState("");
  const now = `${month} ${room}`;
  const short = tooLong === now;

  useEffect(() => {
    const el = line.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setRoom(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Before anything is painted.
  useLayoutEffect(() => {
    const el = name.current;
    if (!short && el && el.scrollWidth > el.clientWidth) setTooLong(now);
  }, [short, now]);

  return (
    <span ref={line} data-kito-kal-mitjahr="">
      <span ref={name}>{short ? names.short(date) : month}</span>
      <small>{names.year(date)}</small>
    </span>
  );
}
