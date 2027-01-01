import { addDays, differenceInCalendarDays, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from "date-fns";
import { parseDay, type KitoCalItem, type WeekStart } from "@/components/kitomail/calendar/kito-cal-months";

/** kitomail (r8c, 26.12.2026): the arithmetic of the phone's week, day and agenda. */

/** A timed event as Bulwark lays out a day (layoutOverlappingEvents): its minutes and its column among those at the same time. */
export interface KitoTimed {
  startMinutes: number;
  endMinutes: number;
  column: number;
  totalColumns: number;
}

/** What is drawn in a day's column: one event, or the count of several. */
export interface KitoBlock<T> {
  startMinutes: number;
  endMinutes: number;
  /** Its place across the column, from 0 to 1. */
  left: number;
  width: number;
  /** The event, or those behind "+3". */
  events: T[];
}

/** How much of a narrow column the first of three or more events at the same time keeps. */
export const KITO_FIRST_LANE = 0.56;

/** Splits what overlaps from what does not; `sorted` by start. */
export function overlapGroups<T extends { startMinutes: number; endMinutes: number }>(sorted: T[]): T[][] {
  const groups: T[][] = [];
  let end = -1;
  for (const part of sorted) {
    if (groups.length > 0 && part.startMinutes < end) groups[groups.length - 1].push(part);
    else groups.push([part]);
    end = groups[groups.length - 1].length === 1 ? part.endMinutes : Math.max(end, part.endMinutes);
  }
  return groups;
}

/**
 * The blocks of one day. Side by side, as Bulwark places them; in the week's narrow columns
 * (`narrow`) only two fit: from three at the same time on, the first keeps its name and the others
 * become one block with their number.
 */
export function blocksOfDay<T extends KitoTimed>(layouts: T[], narrow: boolean): KitoBlock<T>[] {
  const whole = (part: T, left: number, width: number): KitoBlock<T> => (
    { startMinutes: part.startMinutes, endMinutes: part.endMinutes, left, width, events: [part] }
  );
  return overlapGroups(layouts).flatMap((group) => {
    const columns = Math.max(1, ...group.map((part) => part.totalColumns));
    if (!narrow || columns <= 2) return group.map((part) => whole(part, part.column / columns, 1 / columns));
    const first = group.filter((part) => part.column === 0);
    const others = overlapGroups(group.filter((part) => part.column > 0));
    return [
      ...first.map((part) => whole(part, 0, KITO_FIRST_LANE)),
      ...others.map((parts) => ({
        startMinutes: parts[0].startMinutes,
        endMinutes: Math.max(...parts.map((part) => part.endMinutes)),
        left: KITO_FIRST_LANE,
        width: 1 - KITO_FIRST_LANE,
        events: parts,
      })),
    ];
  });
}

/** The time a long press at `y` (px from the first hour) means: the half hour under the finger. */
export function minutesAt(y: number, hourHeight: number, firstMinutes: number, lastMinutes: number): number {
  const minutes = firstMinutes + Math.floor((y / hourHeight) * 2) * 30;
  return Math.max(firstMinutes, Math.min(lastMinutes - 30, minutes));
}

/**
 * What stands above the hours: whole-day events, and the days a timed event covers whole, as an
 * item of their own (`isWhole`).
 */
export function wholeDayItems<T>(items: KitoCalItem<T>[], from: Date, to: Date, isWhole: (event: T, day: Date) => boolean): KitoCalItem<T>[] {
  return items.flatMap((item) => {
    if (item.endDay < from || item.startDay > to) return [];
    if (item.allDay) return [item];
    if (differenceInCalendarDays(item.endDay, item.startDay) < 1) return [];
    const whole: Date[] = [];
    for (let day = item.startDay < from ? from : item.startDay; day <= item.endDay && day <= to; day = addDays(day, 1)) {
      if (isWhole(item.event, day)) whole.push(day);
    }
    return whole.length > 0 ? [{ ...item, startDay: whole[0], endDay: whole[whole.length - 1], allDay: true }] : [];
  });
}

/** The days Bulwark's window holds before it grows, by its key "week:yyyy-MM-dd" (lib/calendar-scroll-window.ts, baseRange). */
export function daysOfWindow(windowKey: string, weekStartsOn: WeekStart): { first: Date; last: Date } {
  const at = windowKey.indexOf(":");
  const day = parseDay(windowKey.slice(at + 1));
  switch (windowKey.slice(0, at)) {
    case "month": return { first: startOfMonth(day), last: endOfMonth(day) };
    case "week": return { first: startOfWeek(day, { weekStartsOn }), last: endOfWeek(day, { weekStartsOn }) };
    case "agenda": return { first: day, last: addDays(day, 30) };
    default: return { first: day, last: day };
  }
}
