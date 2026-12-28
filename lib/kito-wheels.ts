/**
 * kitomail (r8o, 28.12.2026): what the wheels for a date and a time show
 * (components/kitomail/kito-wheels.tsx). Names of days, months and the wheels themselves come
 * from the browser in the app's language, so there are no texts of their own.
 */

export type DatePart = "day" | "month" | "year";

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** "yyyy-MM-dd" as numbers, null when it isn't a date. */
export function readDate(value: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month) ? { year, month, day } : null;
}

export function writeDate(date: { year: number; month: number; day: number }): string {
  return `${String(date.year).padStart(4, "0")}-${pad2(date.month)}-${pad2(Math.min(date.day, daysInMonth(date.year, date.month)))}`;
}

/** Today in the browser's zone, as the date fields count it. */
export function todayDate(now = new Date()): { year: number; month: number; day: number } {
  return { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
}

/** The order day, month and year have in the language ("12 January 2027", "January 12, 2027"). */
export function datePartOrder(locale: string): DatePart[] {
  const order = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .formatToParts(new Date(Date.UTC(2027, 0, 12)))
    .map((part) => part.type)
    .filter((type): type is DatePart => type === "day" || type === "month" || type === "year");
  return order.length === 3 ? order : ["day", "month", "year"];
}

/** The months' names; the short ones where a language's are too long for the wheel. */
export function monthNames(locale: string): string[] {
  const names = (month: "long" | "short") => {
    const format = new Intl.DateTimeFormat(locale, { month, timeZone: "UTC" });
    return Array.from({ length: 12 }, (_, i) => format.format(new Date(Date.UTC(2027, i, 1))));
  };
  const long = names("long");
  return long.some((name) => name.length > 10) ? names("short") : long;
}

/** The weekday of each day of the month, short ("Tue"). */
export function weekdayNames(year: number, month: number, locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  // The first is a Sunday.
  const week = Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2027, 0, 3 + i))));
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return Array.from({ length: daysInMonth(year, month) }, (_, i) => week[(first + i) % 7]);
}

/** What a wheel is called for a screen reader: "Hour", "Month" in the app's language. */
export function wheelName(field: DatePart | "hour" | "minute" | "dayPeriod", locale: string): string {
  try {
    return new Intl.DisplayNames(locale, { type: "dateTimeField" }).of(field) ?? field;
  } catch {
    return field;
  }
}

/** A date as the phone's own field shows it: "28.12.2026". */
export function shortDate(value: string, locale: string): string {
  const date = readDate(value);
  if (!date) return "";
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(date.year, date.month - 1, date.day)));
}

/** The years to choose from: from 1900 to fifty years ahead, and always the one that is set. */
export function yearRange(year: number, thisYear: number): { first: number; last: number } {
  return { first: Math.min(1900, year), last: Math.max(thisYear + 50, year) };
}

/* r8p (28.12.2026): a day and a time in one sheet, where both are asked for together. */

/** Days since 1970, so that days can be counted on over the ends of months and years. */
export function dayNumber(date: { year: number; month: number; day: number }): number {
  return Math.round(Date.UTC(date.year, date.month - 1, date.day) / 86_400_000);
}

function dateOfNumber(day: number): { year: number; month: number; day: number } {
  const date = new Date(day * 86_400_000);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export interface When {
  /** dayNumber */
  day: number;
  hour: number;
  minute: number;
}

/** "yyyy-MM-ddTHH:mm", what a datetime-local field holds; null when it is empty or isn't one. */
export function readWhen(value: string): When | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/.exec(value);
  const date = m && readDate(m[1]);
  if (!m || !date || Number(m[2]) > 23 || Number(m[3]) > 59) return null;
  return { day: dayNumber(date), hour: Number(m[2]), minute: Number(m[3]) };
}

export function writeWhen(when: When): string {
  return `${writeDate(dateOfNumber(when.day))}T${pad2(when.hour)}:${pad2(when.minute)}`;
}

/** Where the wheels stand when nothing is set: the next full hour. */
export function nextHour(now = new Date()): When {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), now.getHours() + 1);
  return { day: dayNumber(todayDate(next)), hour: next.getHours(), minute: 0 };
}

/** A day set further away than this from the days on offer gets days of its own around it. */
const FAR_DAYS = 1100;

/** The days to choose from: always with the one the wheel stands on. */
export function dayRange(set: number, first: number, last: number): { first: number; last: number } {
  if (set >= first && set <= last) return { first, last };
  if (set < first - FAR_DAYS || set > last + FAR_DAYS) return { first: set - 366, last: set + 366 };
  return { first: Math.min(first, set), last: Math.max(last, set) };
}

/** The rows of the wheel for the day: "Wed" and "13 Jan"; in numbers where both together are too long for it. */
export function dayNames(first: number, last: number, locale: string): { hint: string; text: string }[] {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  // The first is a Sunday.
  const week = Array.from({ length: 7 }, (_, i) => weekday.format(new Date(Date.UTC(2027, 0, 3 + i))));
  const inWords = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const longest = (texts: string[]) => Math.max(...texts.map((text) => text.length));
  const tooLong = longest(week) + longest(Array.from({ length: 12 }, (_, i) => inWords.format(new Date(Date.UTC(2027, i, 28))))) > 12;
  const format = tooLong ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", timeZone: "UTC" }) : inWords;
  return Array.from({ length: last - first + 1 }, (_, i) => {
    const date = new Date((first + i) * 86_400_000);
    return { hint: week[date.getUTCDay()], text: format.format(date) };
  });
}
