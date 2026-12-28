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
