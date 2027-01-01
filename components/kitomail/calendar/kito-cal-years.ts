import type { WeekStart } from "@/components/kitomail/calendar/kito-cal-months";

/**
 * kitomail (r8j, 27.12.2026): the arithmetic of the phone's year. Every year is a block of its own
 * (its name, then twelve small months in rows), and a row is as high as its longest month. So a
 * year's place is known before anything is drawn, as in the month's list (kito-cal-months.ts).
 */

/** What the stylesheet draws (px, at the normal font size); all but SIDE and COLUMN_GAP grow with it. */
export const KITO_YEAR_NAME = 46;
/** Above the first row and below the last one. */
const HEAD = 14;
const FOOT = 20;
const ROW_GAP = 20;
/** A small month's name with the room below it, and one of its weeks. */
const MONTH_NAME = 32;
const WEEK = 16;
/** To the sides of the page, and between two months. */
const SIDE = 20;
const COLUMN_GAP = 16;
/** The least a small month needs: seven times two digits. */
const MONTH_WIDTH = 88;
/** The numbers, the room between two of them, and how wide two digits are for their size. */
const DIGITS = 10;
const DIGIT_ROOM = 1.5;
const DIGITS_WIDE = 1.3;

/** Years before and after the one the list opens with. */
const YEARS_AROUND = 100;

export interface KitoYear {
  year: number;
  /** Where the block starts in the list, and how tall it is (px). */
  top: number;
  height: number;
  /** Where each month starts and ends within the block (px). */
  months: { top: number; bottom: number }[];
}

/** How many months stand side by side: three on a phone, four on a wide one, fewer with large text. */
export function yearColumns(width: number, scale: number): number {
  const fit = (width - 2 * SIDE + COLUMN_GAP) / (MONTH_WIDTH * scale + COLUMN_GAP);
  return [4, 3, 2].find((columns) => columns <= fit) ?? 1;
}

/** The size of the numbers (px): a little smaller where a month is too narrow for them, so that they never touch. */
export function yearDigits(width: number, columns: number, scale: number): number {
  const month = (width - 2 * SIDE - (columns - 1) * COLUMN_GAP) / columns;
  return Math.min(DIGITS * scale, Math.round(((month / 7 - DIGIT_ROOM) / DIGITS_WIDE) * 10) / 10);
}

function weeksIn(year: number, month: number, weekStartsOn: WeekStart): number {
  return Math.ceil((daysBefore(year, month, weekStartsOn) + daysIn(year, month)) / 7);
}

function daysBefore(year: number, month: number, weekStartsOn: WeekStart): number {
  return (new Date(year, month, 1).getDay() - weekStartsOn + 7) % 7;
}

function daysIn(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** The years around `middle`, each with its place in the list. */
export function layoutYears(middle: number, weekStartsOn: WeekStart, columns: number, scale: number, around = YEARS_AROUND): KitoYear[] {
  let top = 0;
  return Array.from({ length: around * 2 + 1 }, (_, i) => {
    const year = middle - around + i;
    const months: KitoYear["months"] = [];
    let y = KITO_YEAR_NAME + HEAD;
    for (let first = 0; first < 12; first += columns) {
      const row = Array.from({ length: columns }, (__, c) => MONTH_NAME + WEEK * weeksIn(year, first + c, weekStartsOn));
      const height = Math.max(...row);
      for (const own of row) months.push({ top: y * scale, bottom: (y + own) * scale });
      y += height + ROW_GAP;
    }
    const block = { year, top, height: (y - ROW_GAP + FOOT) * scale, months };
    top += block.height;
    return block;
  });
}

/** Where the list has to be scrolled so that the year's months start right under the head, its name behind it. */
export function yearStart(year: KitoYear, scale: number): number {
  return year.top + KITO_YEAR_NAME * scale;
}

/**
 * A small month as seven columns, one per weekday, each its numbers below one another with "" where
 * a week has no such day: seven pieces of text and not up to 42 elements.
 */
export function monthColumns(year: number, month: number, weekStartsOn: WeekStart): (number | "")[][] {
  const before = daysBefore(year, month, weekStartsOn);
  const days = daysIn(year, month);
  const weeks = weeksIn(year, month, weekStartsOn);
  return Array.from({ length: 7 }, (_, column) => Array.from({ length: weeks }, (__, week) => {
    const day = week * 7 + column - before + 1;
    return day >= 1 && day <= days ? day : "";
  }));
}

/** yyyy-MM of a year's months. */
export function monthsOfYear(year: number): string[] {
  return Array.from({ length: 12 }, (_, month) => `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}`);
}
