import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '@/lib/jmap/types';
import { layoutOverlappingEvents } from '@/lib/calendar-utils';
import { layoutAgenda } from '../kito-cal-agenda';
import type { KitoCalItem } from '../kito-cal-months';
import { KITO_FIRST_LANE, blocksOfDay, daysOfWindow, minutesAt, overlapGroups, wholeDayItems } from '../kito-cal-time';
import { useKitoCalItems } from '../use-kito-cal-events';

// kitomail (r8c): the arithmetic of the phone's week, day and agenda.
const at = (hour: number, minute = 0) => hour * 60 + minute;
const event = (id: string, start: string, duration: string, extra: Partial<CalendarEvent> = {}) => ({
  id, title: id, start, duration, calendarIds: { a: true }, showWithoutTime: false, status: 'confirmed', ...extra,
}) as unknown as CalendarEvent;
const day = new Date(2027, 0, 14);
const laidOut = (...events: CalendarEvent[]) => layoutOverlappingEvents(events, day);
const names = (blocks: { events: { event: CalendarEvent }[] }[]) => blocks.map((block) => block.events.map((part) => part.event.id).join('+'));

describe('events at the same time', () => {
  const four = [
    event('a', '2027-01-14T15:00:00', 'PT2H'),
    event('b', '2027-01-14T16:00:00', 'PT45M'),
    event('c', '2027-01-14T16:00:00', 'PT1H'),
    event('d', '2027-01-14T16:15:00', 'PT45M'),
  ];

  it('stand side by side in the day', () => {
    const blocks = blocksOfDay(laidOut(...four), false);
    expect(blocks).toHaveLength(4);
    expect(new Set(blocks.map((block) => block.width))).toEqual(new Set([0.25]));
  });

  it('share the week\'s narrow column as long as there are two of them', () => {
    const blocks = blocksOfDay(laidOut(four[0], four[1]), true);
    expect(names(blocks)).toEqual(['a', 'b']);
    expect(blocks.map((block) => [block.left, block.width])).toEqual([[0, 0.5], [0.5, 0.5]]);
  });

  it('from three on, the first keeps its name and the others are counted', () => {
    const blocks = blocksOfDay(laidOut(...four), true);
    expect(blocks.map((block) => block.events.length)).toEqual([1, 3]);
    expect(names(blocks)[0]).toBe('a');
    expect(blocks[0].width).toBe(KITO_FIRST_LANE);
    expect([blocks[1].startMinutes, blocks[1].endMinutes]).toEqual([at(16), at(17)]);
    expect(blocks[1].left + blocks[1].width).toBeCloseTo(1);
  });

  it('do not reach the ones after them', () => {
    const part = (startMinutes: number, endMinutes: number) => ({ startMinutes, endMinutes });
    expect(overlapGroups([part(60, 120), part(90, 100), part(110, 130), part(130, 140)]).map((group) => group.length)).toEqual([3, 1]);
  });
});

describe('a place in the hours', () => {
  it('means the half hour under the finger, inside the hours shown', () => {
    expect(minutesAt(0, 64, at(8), at(20))).toBe(at(8));
    expect(minutesAt(4.6 * 64, 64, at(8), at(20))).toBe(at(12, 30));
    expect(minutesAt(9999, 64, at(8), at(20))).toBe(at(19, 30));
    expect(minutesAt(-5, 64, at(8), at(20))).toBe(at(8));
  });
});

describe('what stands above the hours', () => {
  const item = (startDay: number, endDay: number, allDay: boolean) => ({ event: 'x', title: 'x', startDay: new Date(2027, 0, startDay), endDay: new Date(2027, 0, endDay), allDay }) as unknown as KitoCalItem<string>;
  const from = new Date(2027, 0, 11);
  const to = new Date(2027, 0, 17);

  it('is what goes on all day, and the days a timed event covers whole', () => {
    const whole = (_: string, date: Date) => date.getDate() > 13 && date.getDate() < 16;
    expect(wholeDayItems([item(12, 12, true)], from, to, whole)).toHaveLength(1);
    expect(wholeDayItems([item(12, 12, false)], from, to, whole)).toHaveLength(0);
    const [middle] = wholeDayItems([item(13, 16, false)], from, to, whole);
    expect([middle.startDay.getDate(), middle.endDay.getDate(), middle.allDay]).toEqual([14, 15, true]);
    expect(wholeDayItems([item(19, 20, true)], from, to, whole)).toHaveLength(0);
  });
});

describe('Bulwark\'s window of days', () => {
  it('is read from its key', () => {
    const days = (key: string) => { const { first, last } = daysOfWindow(key, 1); return [first.getMonth() + 1, first.getDate(), last.getMonth() + 1, last.getDate()]; };
    expect(days('month:2027-01-12')).toEqual([1, 1, 1, 31]);
    expect(days('week:2027-01-14')).toEqual([1, 11, 1, 17]);
    expect(days('day:2027-01-14')).toEqual([1, 14, 1, 14]);
    expect(days('agenda:2027-01-12')).toEqual([1, 12, 2, 11]);
  });
});

describe('the agenda\'s days', () => {
  const size = { heading: 42, row: 66, empty: 48 };
  const items = renderHook(() => useKitoCalItems([
    event('Kino', '2027-01-15T19:00:00', 'PT2H'),
    event('Urlaub', '2027-01-14T00:00:00', 'P2D', { showWithoutTime: true, timeZone: null } as Partial<CalendarEvent>),
    event('Arzt', '2027-01-15T09:00:00', 'PT1H'),
  ])).result.current;

  it('have their place without being drawn; today is there also when nothing is on', () => {
    const days = layoutAgenda(items, '2027-01-10', '2027-01-31', ['2027-01-12'], size);
    expect(days.map(({ key }) => key)).toEqual(['2027-01-12', '2027-01-14', '2027-01-15']);
    expect(days.map(({ top, height }) => [top, height])).toEqual([[0, 90], [90, 108], [198, 240]]);
    expect(days[2].entries.map(({ item }) => item.title)).toEqual(['Urlaub', 'Arzt', 'Kino']);
  });

  it('end where the window ends', () => {
    expect(layoutAgenda(items, '2027-01-15', '2027-01-31', ['2027-01-12'], size).map(({ key }) => key)).toEqual(['2027-01-15']);
  });
});
