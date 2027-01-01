import { describe, expect, it } from 'vitest';
import { kitoListPeriodLabel, kitoListPeriods } from '@/lib/kito-list-periods';

// kitomail (28.12.2026): the list by day, week, month and year.
const TZ = 'Europe/Berlin';
const MONDAY = 1;
const at = (iso: string, now: string, first = MONDAY, tz = TZ) => kitoListPeriods(new Date(now), tz, first)(iso);

describe('kitoListPeriods', () => {
  // Thursday, 12 November 2026.
  const now = '2026-11-12T11:00:00Z';
  it.each([
    ['2026-11-12T00:30:00Z', 'today'],
    ['2026-11-20T08:00:00Z', 'today'], // a date in the future
    ['2026-11-11T08:00:00Z', 'yesterday'],
    ['2026-11-10T08:00:00Z', 'this_week'],
    ['2026-11-09T08:00:00Z', 'this_week'], // Monday
    ['2026-11-08T08:00:00Z', 'last_week'], // Sunday
    ['2026-11-02T08:00:00Z', 'last_week'], // the Monday before
    ['2026-11-01T08:00:00Z', 'this_month'],
    ['2026-10-31T08:00:00Z', 'month-2026-10'],
    ['2026-01-01T08:00:00Z', 'month-2026-1'],
    ['2025-12-31T08:00:00Z', 'month-2025-12'],
    ['2025-01-01T08:00:00Z', 'month-2025-1'],
    ['2024-12-31T08:00:00Z', 'year-2024'],
    ['2019-05-05T08:00:00Z', 'year-2019'],
    ['no date', 'undated'],
  ])('puts %s under %s', (date, period) => {
    expect(at(date, now)).toBe(period);
  });

  it('is Yesterday, not Last week, on a Monday', () => {
    expect(at('2026-11-08T08:00:00Z', '2026-11-09T11:00:00Z')).toBe('yesterday');
    expect(at('2026-11-07T08:00:00Z', '2026-11-09T11:00:00Z')).toBe('last_week');
  });

  it('starts the week where the calendar does', () => {
    // Sunday first: Sunday the 8th is in this week.
    expect(at('2026-11-08T08:00:00Z', now, 0)).toBe('this_week');
    expect(at('2026-11-07T08:00:00Z', now, 0)).toBe('last_week');
    // Saturday first.
    expect(at('2026-11-07T08:00:00Z', now, 6)).toBe('this_week');
  });

  it('keeps last week over the turn of the year', () => {
    // Tuesday, 5 January 2027.
    expect(at('2026-12-30T08:00:00Z', '2027-01-05T11:00:00Z')).toBe('last_week');
    expect(at('2026-12-27T08:00:00Z', '2027-01-05T11:00:00Z')).toBe('month-2026-12');
    expect(at('2025-12-31T08:00:00Z', '2027-01-05T11:00:00Z')).toBe('year-2025');
  });

  it('counts days in the time zone', () => {
    expect(at('2026-11-11T23:30:00Z', now)).toBe('today');
    expect(at('2026-11-11T23:30:00Z', now, MONDAY, 'UTC')).toBe('yesterday');
    // Midnight of the new year in Berlin.
    expect(at('2024-12-31T23:30:00Z', now)).toBe('month-2025-1');
  });

  it('is the same across a clock change', () => {
    // Sunday, 25 October 2026 has 25 hours in Berlin.
    expect(at('2026-10-24T22:30:00Z', '2026-10-26T00:30:00Z')).toBe('yesterday');
    expect(at('2026-10-24T21:30:00Z', '2026-10-26T00:30:00Z')).toBe('last_week');
  });
});

describe('kitoListPeriodLabel', () => {
  const t = { list: (k: string) => `list:${k}`, date: (k: string) => `date:${k}` };
  it("takes Bulwark's words", () => {
    expect(kitoListPeriodLabel('today', t, 'de')).toBe('list:date_groups.today');
    expect(kitoListPeriodLabel('this_week', t, 'de')).toBe('date:this_week');
    expect(kitoListPeriodLabel('last_week', t, 'de')).toBe('list:date_groups.last_week');
    expect(kitoListPeriodLabel('this_month', t, 'de')).toBe('date:this_month');
    expect(kitoListPeriodLabel('undated', t, 'de')).toBe('list:date_groups.older');
    expect(kitoListPeriodLabel('pinned', t, 'de')).toBe('list:pinned');
  });

  it('names months in the language and years by number', () => {
    expect(kitoListPeriodLabel('month-2026-12', t, 'de')).toBe('Dezember 2026');
    expect(kitoListPeriodLabel('month-2026-3', t, 'en-US')).toBe('March 2026');
    expect(kitoListPeriodLabel('month-2026-1', t, 'fr')).toBe('Janvier 2026');
    expect(kitoListPeriodLabel('year-2024', t, 'de')).toBe('2024');
  });
});
