import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  format,
  startOfMonth,
  startOfWeek,
} from "date-fns";

/**
 * kitomail (r8a, 26.12.2026): the arithmetic of the phone's month view. Every month is a block of
 * its own (its name, then its weeks) and every week has the same height, so a month's place is known
 * before a single event is: nothing moves when events arrive, and only the weeks near the screen
 * have to be drawn.
 */

export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface KitoMonth {
  /** yyyy-MM */
  key: string;
  first: Date;
  /** The first day of each of its weeks. */
  weeks: Date[];
  /** Where the block starts in the list, and how tall it is (px). */
  top: number;
  height: number;
}

/** What one month's block measures (px). */
export interface KitoMonthSize {
  /** The line with the month's name. */
  name: number;
  week: number;
}

/** Months on either side of the middle one. */
export const KITO_MONTHS_AROUND = 24;

export function monthKey(date: Date): string {
  return format(date, "yyyy-MM");
}

export function dayKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function parseDay(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** The first day of each week the month touches. */
export function weeksOfMonth(date: Date, weekStartsOn: WeekStart): Date[] {
  const first = startOfMonth(date);
  const next = addMonths(first, 1);
  const weeks: Date[] = [];
  for (let week = startOfWeek(first, { weekStartsOn }); week < next; week = addDays(week, 7)) weeks.push(week);
  return weeks;
}

export function weekDays(weekStart: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** The months around `middle`, each with its place in the list. */
export function layoutMonths(middle: Date, weekStartsOn: WeekStart, size: KitoMonthSize, around = KITO_MONTHS_AROUND): KitoMonth[] {
  const start = startOfMonth(middle);
  let top = 0;
  return Array.from({ length: around * 2 + 1 }, (_, i) => {
    const first = addMonths(start, i - around);
    const weeks = weeksOfMonth(first, weekStartsOn);
    const month = { key: monthKey(first), first, weeks, top, height: size.name + weeks.length * size.week };
    top += month.height;
    return month;
  });
}

/** What the list is drawn from: a month's name (no `week`), or one of its weeks by its first day. */
export interface KitoRow {
  key: string;
  top: number;
  month: KitoMonth;
  week?: Date;
}

export function rowsOfMonths(months: KitoMonth[], size: KitoMonthSize): KitoRow[] {
  return months.flatMap((month) => [
    { key: month.key, top: month.top, month },
    ...month.weeks.map((week, i) => ({ key: `${month.key} ${dayKey(week)}`, top: month.top + size.name + i * size.week, month, week })),
  ]);
}

/** The index of the row (or month) at `y`, the first or last one beyond the ends. */
export function rowIndexAt(rows: { top: number }[], y: number): number {
  let low = 0;
  let high = rows.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (rows[middle].top <= y) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** The first and last row (or month) that reach into `from`…`to`. */
export function rowsBetween(rows: { top: number }[], from: number, to: number): [number, number] {
  return [rowIndexAt(rows, from), rowIndexAt(rows, Math.max(from, to))];
}

/** Where the list has to be scrolled so that the month's weeks start right under the head, its name behind it. */
export function monthStart(month: KitoMonth, size: KitoMonthSize): number {
  // One pixel more: the head's line and the first week's line are not both there.
  return month.top + size.name + 1;
}

export function indexOfMonth(months: KitoMonth[], date: Date): number {
  const index = differenceInCalendarMonths(date, months[0].first);
  return index >= 0 && index < months.length ? index : -1;
}

/** An event as the weeks draw it: its days and its time are worked out once, not in every week. */
export interface KitoCalItem<T> {
  event: T;
  startDay: Date;
  endDay: Date;
  /** Whole days, or going on over midnight at both ends. */
  allDay: boolean;
  /** Its start (ms). */
  at: number;
  title: string;
}

/** The items by the first day of every week they reach into, each looked at once. */
export function byWeek<T extends { startDay: Date; endDay: Date }>(items: T[], weekStartsOn: WeekStart): Map<string, T[]> {
  const weeks = new Map<string, T[]>();
  for (const item of items) {
    for (let week = startOfWeek(item.startDay, { weekStartsOn }); week <= item.endDay; week = addDays(week, 7)) {
      const key = dayKey(week);
      const list = weeks.get(key);
      if (list) list.push(item);
      else weeks.set(key, [item]);
    }
  }
  return weeks;
}

export interface KitoCalPart<T> {
  item: KitoCalItem<T>;
  startIndex: number;
  span: number;
  row: number;
}

/**
 * The bars of one week and their rows, as Bulwark's month packs them (packWeekSegments): by first
 * day, the longer ones first, whole days before times. `isFirst` gets its days' first free row
 * before all others. `within` are the first and last day drawn (r8q): a bar ends there.
 */
export function packWeek<T>(items: KitoCalItem<T>[], weekStart: Date, isFirst: (event: T) => boolean = () => false, within: [number, number] = [0, 6]): KitoCalPart<T>[] {
  const parts = items.map((item) => {
    const startIndex = Math.max(within[0], differenceInCalendarDays(item.startDay, weekStart));
    const endIndex = Math.min(within[1], differenceInCalendarDays(item.endDay, weekStart));
    return { item, startIndex, span: endIndex - startIndex + 1, row: 0 };
  }).filter((part) => part.span > 0);
  parts.sort((a, b) => Number(isFirst(b.item.event)) - Number(isFirst(a.item.event))
    || a.startIndex - b.startIndex
    || b.span - a.span
    || Number(b.item.allDay) - Number(a.item.allDay)
    || a.item.at - b.item.at
    || a.item.title.localeCompare(b.item.title));
  const taken: boolean[][] = [];
  for (const part of parts) {
    const days = Array.from({ length: part.span }, (_, i) => part.startIndex + i);
    while (days.some((day) => taken[part.row]?.[day])) part.row += 1;
    const row = (taken[part.row] ??= []);
    for (const day of days) row[day] = true;
  }
  return parts;
}
