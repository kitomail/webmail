import { addDays, differenceInCalendarDays, format, startOfDay } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { computeScrollWindow, freshScrollWindowState, growScrollWindow } from '@/lib/calendar-scroll-window';
import { buildWeekSegments, getEventDayBounds, getEventStartDate } from '@/lib/calendar-utils';
import type { CalendarEvent } from '@/lib/jmap/types';
import { byWeek, dayKey, indexOfMonth, layoutMonths, monthStart, packWeek, parseDay, rowIndexAt, rowsBetween, rowsOfMonths, weeksOfMonth } from '../kito-cal-months';
import { goesSideways, pageOfSwipe } from '../use-kito-cal-pager';
import { coversDays, keptEventsFor, widenSteps, widenWindow } from '../use-kito-cal-events';

// kitomail (r8a): the arithmetic of the phone's month - places that do not depend on events.
const size = { name: 46, week: 104 };
const months = layoutMonths(new Date(2027, 0, 12), 1, size, 3);

describe('months below one another (kitomail r8a)', () => {
  it('gives every month its weeks, whole ones, from the user\'s first weekday', () => {
    expect(weeksOfMonth(new Date(2027, 0, 12), 1).map(dayKey)).toEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']);
    expect(weeksOfMonth(new Date(2027, 0, 12), 0).map(dayKey)).toEqual(['2026-12-27', '2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24', '2027-01-31']);
    expect(weeksOfMonth(new Date(2027, 1, 1), 1)).toHaveLength(4);
  });

  it('places them without a gap and finds them again', () => {
    expect(months.map((m) => m.key)).toEqual(['2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04']);
    for (let i = 1; i < months.length; i++) expect(months[i].top).toBe(months[i - 1].top + months[i - 1].height);
    for (const [i, month] of months.entries()) {
      expect(rowIndexAt(months, month.top)).toBe(i);
      expect(rowIndexAt(months, month.top + month.height - 1)).toBe(i);
      expect(monthStart(month, size)).toBe(month.top + 47);
    }
    expect(rowIndexAt(months, -50)).toBe(0);
    expect(rowIndexAt(months, 1e6)).toBe(6);
    expect(indexOfMonth(months, new Date(2027, 1, 28))).toBe(4);
    expect(indexOfMonth(months, new Date(2028, 1, 28))).toBe(-1);
    expect(rowsBetween(months, months[2].top + 5, months[4].top + 5)).toEqual([2, 4]);
    const rows = rowsOfMonths(months, size);
    expect(rows).toHaveLength(months.reduce((n, m) => n + 1 + m.weeks.length, 0));
    expect(rows[1]).toMatchObject({ key: '2026-10 2026-09-28', top: 46 });
    expect(rows.find((row) => row.key === '2027-01 2027-01-18')?.top).toBe(months[3].top + 46 + 3 * 104);
  });

  it('puts an event into every week it reaches, also over the change of the clocks', () => {
    const bounds = (a: string, b: string) => ({ startDay: parseDay(a), endDay: parseDay(b) });
    const map = byWeek([bounds('2027-03-26', '2027-04-02'), bounds('2027-03-29', '2027-03-29')], 1);
    expect([...map.keys()]).toEqual(['2027-03-22', '2027-03-29']);
    expect(map.get('2027-03-29')).toHaveLength(2);
  });
});

describe('the bars of a week (kitomail r8a)', () => {
  const week = parseDay('2027-01-11');
  const event = (id: string, start: string, duration: string, allDay = false) => ({
    id, title: id, start, duration, calendarIds: { a: true }, showWithoutTime: allDay, timeZone: null,
  }) as unknown as CalendarEvent;
  const events = [
    event('late', '2027-01-12T20:00:00', 'PT1H'), event('early', '2027-01-12T08:00:00', 'PT1H'), event('holiday', '2027-01-09T00:00:00', 'P5D', true),
    event('day', '2027-01-12T00:00:00', 'P1D', true), event('trip', '2027-01-14T00:00:00', 'P9D', true), event('night', '2027-01-13T22:00:00', 'PT9H'),
    event('b', '2027-01-15T10:00:00', 'PT1H'), event('a', '2027-01-15T10:00:00', 'PT1H'),
  ];
  const items = events.map((e) => ({ event: e, ...getEventDayBounds(e), allDay: !!e.showWithoutTime, at: getEventStartDate(e).getTime(), title: e.title || '' }));
  const plain = (parts: { id: string; startIndex: number; span: number; row: number }[]) => parts.map((p) => `${p.id} ${p.startIndex}+${p.span} @${p.row}`).sort();
  it('lie as in Bulwark\'s month', () => {
    const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
    const own = packWeek(items, week).map((p) => ({ id: p.item.event.id, startIndex: p.startIndex, span: p.span, row: p.row }));
    const theirs = buildWeekSegments(events, days).map((p) => ({ id: p.event.id, startIndex: p.startIndex, span: p.span, row: p.row }));
    expect(own).toHaveLength(8);
    expect(plain(own)).toEqual(plain(theirs));
  });
  it('the one just saved comes first', () => {
    expect(packWeek(items, week, (e) => e.id === 'late').find((p) => p.item.event.id === 'late')?.row).toBe(0);
  });
});

describe('Bulwark\'s window of days (kitomail r8a)', () => {
  const options = { weekStartsOn: 1 as const };
  it('is widened as often as it takes, in one go', () => {
    expect(widenSteps(0, 0)).toBe(0);
    expect(widenSteps(0, 20)).toBe(1);
    expect(widenSteps(0, 31)).toBe(2);
    expect(widenSteps(30, 100)).toBe(2);
    expect(widenSteps(365, 900)).toBe(0);
    for (const [from, to] of [['2026-11-30', '2027-04-04'], ['2026-08-03', '2027-02-07'], ['2026-12-28', '2027-12-26']]) {
      let state = freshScrollWindowState('month', new Date(2027, 0, 12));
      const now = () => computeScrollWindow(state, options);
      const window = now();
      widenWindow({
        windowKey: `month:${state.anchorKey}`, rangeStart: window.start, rangeEnd: window.end, from, to,
        onExtendStart: () => { state = growScrollWindow(state, 'before'); },
        onExtendEnd: () => { state = growScrollWindow(state, 'after'); },
      });
      expect(dayKey(now().start) <= from, from).toBe(true);
      expect(dayKey(now().end) >= to, to).toBe(true);
    }
  });

  it('is left alone when it holds the months already', () => {
    let calls = 0;
    widenWindow({
      windowKey: 'month:2027-01-12', rangeStart: parseDay('2026-12-28'), rangeEnd: parseDay('2027-03-07'), from: '2026-12-28', to: '2027-03-07',
      onExtendStart: () => { calls += 1; }, onExtendEnd: () => { calls += 1; },
    });
    expect(calls).toBe(0);
  });
});

describe('events kept until the month is loaded again (kitomail r8a)', () => {
  const event = (id: string, day: string, calendar = 'a') => ({
    id, title: id, start: `${day}T10:00:00`, duration: 'PT1H', calendarIds: { [calendar]: true }, showWithoutTime: false,
  }) as unknown as CalendarEvent;
  const loaded = { start: '2027-01-20T00:00:00', end: '2027-01-20T23:59:59' };
  it('shows the days that are not loaded, and only what the server said on those that are', () => {
    const before = [event('old', '2027-01-05'), event('gone', '2027-01-20'), event('moved', '2027-01-20'), event('off', '2027-01-06', 'b')];
    expect(keptEventsFor(before, [event('moved', '2027-01-20')], loaded, ['a']).map((e) => e.id)).toEqual(['old']);
    // After a failed load nobody knows which days are loaded.
    expect(keptEventsFor(before, [], null, ['a']).map((e) => e.id)).toEqual(['old', 'gone', 'moved']);
  });
  it('knows which days are loaded', () => {
    expect(coversDays(loaded, '2027-01-20', '2027-01-20')).toBe(true);
    expect(coversDays(loaded, '2027-01-19', '2027-01-20')).toBe(false);
    expect(coversDays(null, '2027-01-19', '2027-01-20')).toBe(false);
  });
});

describe('turning pages (kitomail r8a)', () => {
  it('tells a swipe from scrolling and a pull from a turn', () => {
    expect(goesSideways(30, 10)).toBe(true);
    expect(goesSideways(-30, 25)).toBe(false);
    expect(pageOfSwipe(-140, 900, 393)).toBe(1);
    expect(pageOfSwipe(60, 120, 393)).toBe(-1);
    expect(pageOfSwipe(-60, 900, 393)).toBe(0);
    expect(pageOfSwipe(-20, 10, 393)).toBe(0);
  });
});

it('counts days the way the views do', () => {
  expect(differenceInCalendarDays(addDays(startOfDay(new Date(2027, 2, 27)), 2), new Date(2027, 2, 27))).toBe(2);
  expect(format(parseDay('2027-03-28'), 'yyyy-MM-dd')).toBe('2027-03-28');
});
