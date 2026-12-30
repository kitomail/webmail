import { describe, expect, it } from 'vitest';
import {
  datePartOrder, dayNames, dayNumber, dayRange, daysInMonth, monthNames, nextHour, readDate, readWhen, shortDate, weekdayNames, wheelName, writeDate, writeWhen, yearRange,
} from '../kito-wheels';

// kitomail (r8o): what the wheels for a date show.

describe('the wheels\' dates', () => {
  it('reads and writes a date, and nothing that isn\'t one', () => {
    expect(readDate('2027-01-12')).toEqual({ year: 2027, month: 1, day: 12 });
    for (const text of ['', '2027-02-30', '2027-13-01', '--04-12', '12.01.2027']) expect(readDate(text)).toBeNull();
    expect(writeDate({ year: 2027, month: 2, day: 31 })).toBe('2027-02-28');
    expect(writeDate({ year: 987, month: 3, day: 4 })).toBe('0987-03-04');
  });

  it('knows a leap year', () => {
    expect([daysInMonth(2027, 2), daysInMonth(2028, 2), daysInMonth(1900, 2), daysInMonth(2000, 2)]).toEqual([28, 29, 28, 29]);
  });

  it('puts day, month and year in the language\'s order', () => {
    expect(datePartOrder('de')).toEqual(['day', 'month', 'year']);
    expect(datePartOrder('en')).toEqual(['month', 'day', 'year']);
    expect(datePartOrder('ja')).toEqual(['year', 'month', 'day']);
  });

  it('names the months, short where a language\'s names are long', () => {
    expect(monthNames('de')[8]).toBe('September');
    expect(monthNames('nb')[11]).toBe('desember');
    expect(Math.max(...monthNames('el').map((name) => name.length))).toBeLessThan(8);
  });

  it('gives each day its weekday', () => {
    const january = weekdayNames(2027, 1, 'en');
    expect(january).toHaveLength(31);
    expect([january[0], january[11], january[30]]).toEqual(['Fri', 'Tue', 'Sun']);
  });

  it('offers a hundred years back, and the year that is set', () => {
    expect(yearRange(2027, 2026)).toEqual({ first: 1900, last: 2076 });
    expect(yearRange(1850, 2026).first).toBe(1850);
    expect(yearRange(2100, 2026).last).toBe(2100);
  });

  it('writes the date as the phone\'s own field does', () => {
    expect(shortDate('2027-01-05', 'de')).toBe('05.01.2027');
    expect(shortDate('2027-01-05', 'en')).toBe('01/05/2027');
    expect(shortDate('', 'de')).toBe('');
  });

  it('names a wheel in the app\'s language', () => {
    expect(wheelName('minute', 'de')).toBe('Minute');
    expect(wheelName('month', 'nb')).toBe('måned');
  });
});

// kitomail (r8p): a day and a time in one sheet.
describe('a day and a time together', () => {
  const day = (year: number, month: number, date: number) => dayNumber({ year, month, day: date });

  it('reads and writes what a datetime-local field holds', () => {
    for (const text of ['2027-01-13T08:00', '2028-02-29T23:59', '2026-12-31T00:00']) expect(writeWhen(readWhen(text)!)).toBe(text);
    expect(readWhen('2027-01-13T08:00:30')).toEqual({ day: day(2027, 1, 13), hour: 8, minute: 0 });
    for (const text of ['', '2027-01-13', '2027-02-30T08:00', '2027-01-13T24:00', '12027-01-13T08:00']) expect(readWhen(text)).toBeNull();
  });

  it('counts the days on over the end of a month and a year', () => {
    expect(day(2027, 1, 1) - day(2026, 12, 31)).toBe(1);
    expect(writeWhen({ day: day(2027, 2, 28) + 1, hour: 6, minute: 5 })).toBe('2027-03-01T06:05');
  });

  it('starts on the next full hour, tomorrow when it is past eleven at night', () => {
    expect(writeWhen(nextHour(new Date(2026, 11, 28, 16, 30)))).toBe('2026-12-28T17:00');
    expect(writeWhen(nextHour(new Date(2026, 11, 31, 23, 10)))).toBe('2027-01-01T00:00');
  });

  it('always offers the day that is set, without a wheel of a million rows', () => {
    expect(dayRange(110, 100, 130)).toEqual({ first: 100, last: 130 });
    expect(dayRange(40, 100, 130)).toEqual({ first: 40, last: 130 });
    expect(dayRange(200, 100, 130)).toEqual({ first: 100, last: 200 });
    const far = dayRange(day(9999, 12, 31), 100, 130);
    expect(far.last - far.first).toBeLessThan(1000);
  });

  it('names each day with its weekday, in numbers where the month is long', () => {
    expect(dayNames(day(2026, 12, 31), day(2027, 1, 1), 'de')).toEqual([{ hint: 'Do', text: '31. Dez.' }, { hint: 'Fr', text: '1. Jan.' }]);
    for (const locale of ['de', 'en', 'nb', 'pt', 'ru', 'el', 'fi', 'ar', 'ja', 'cs', 'hu', 'lv', 'vi', 'uk']) {
      const longest = Math.max(...dayNames(day(2027, 1, 1), day(2027, 12, 31), locale).map((item) => (item.hint + item.text.replace(/\u200f/g, '')).length));
      expect(longest, locale).toBeLessThanOrEqual(14);
    }
  });
});
