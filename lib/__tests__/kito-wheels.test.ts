import { describe, expect, it } from 'vitest';
import { datePartOrder, daysInMonth, monthNames, readDate, shortDate, weekdayNames, wheelName, writeDate, yearRange } from '../kito-wheels';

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
