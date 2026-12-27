import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Calendar, CalendarEvent } from '@/lib/jmap/types';
import { useCalendarStore } from '@/stores/calendar-store';
import { useSettingsStore } from '@/stores/settings-store';
import { daysBetween, isKitoCalLifted, minutesAfterDrag, scrollStep } from '../kito-cal-lift';
import { setKitoCalShown } from '../kito-cal-shown';
import { setKitoCalSlot } from '../kito-cal-slot';
import { KitoCalMonth } from '../kito-cal-month';
import { KitoCalDayOf, KitoCalWeekOf } from '../kito-cal-views';
import { forgetKitoCalEvents } from '../use-kito-cal-events';
import { startAfterMove } from '../use-kito-cal-move';
import { KITO_CAL_PRESS_MS } from '../use-kito-cal-press';

// kitomail (r8i): on the phone a long press lifts an event, and the finger takes it to another time or day.
vi.mock('@/hooks/use-kito-phone', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => true }));
vi.mock('@/hooks/use-kito-design', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-design')>()), useKitoDesign: () => 'mizu' }));
vi.mock('@/lib/timezone', async (original) => ({ ...(await original<typeof import('@/lib/timezone')>()), displayNow: () => new Date(2027, 0, 12, 10, 24) }));

const HOUR = 76;
const COLUMN = 44;
const calendars = [{ id: 'a', name: 'Kalender', color: '#9B59EE' }] as unknown as Calendar[];
const event = (id: string, start: string, extra: Partial<CalendarEvent> = {}) => ({
  id, title: id, start, duration: 'PT1H', calendarIds: { a: true }, showWithoutTime: false, status: 'confirmed', ...extra,
}) as unknown as CalendarEvent;
const events = [
  event('Zahnarzt', '2027-01-12T09:30:00'),
  event('Garten', '2027-01-14T15:10:00'),
  event('Fest', '2027-01-15T00:00:00', { duration: 'P2D', showWithoutTime: true, timeZone: null } as Partial<CalendarEvent>),
  event('Abo', '2027-01-13T11:00:00'),
];

const base = () => ({
  focus: { date: new Date(2027, 0, 12), nonce: 0 },
  selectedDate: new Date(2027, 0, 12),
  rangeStart: new Date(2026, 11, 7),
  rangeEnd: new Date(2027, 2, 7),
  windowKey: 'week:2027-01-12',
  onExtendStart: vi.fn(),
  onExtendEnd: vi.fn(),
  onVisibleDateChange: vi.fn(),
  events,
  calendars,
  onSelectDate: vi.fn(),
  onOpenDay: vi.fn(),
  onSelectEvent: vi.fn(),
  onCreateAtTime: vi.fn(),
  onCreateAllDay: vi.fn(),
  onJump: vi.fn(),
  onMoveEvent: vi.fn(async () => {}),
  canEditEvent: (e: CalendarEvent) => e.id !== 'Abo',
  isMobile: true,
});

/** A finger (jsdom has no PointerEvent). */
function finger(target: Element, type: string, x = 0, y = 0) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 } });
  act(() => { target.dispatchEvent(e); });
}
const rest = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
/** Presses, waits, goes `dx`, `dy` and lets go; `hold` leaves the finger down. */
function drag(target: Element, from: { x: number; y: number }, dx: number, dy: number, hold = false) {
  finger(target, 'pointerdown', from.x, from.y);
  rest(KITO_CAL_PRESS_MS + 10);
  finger(target, 'pointermove', from.x + dx, from.y + dy);
  rest(40);
  if (!hold) finger(target, 'pointerup', from.x + dx, from.y + dy);
}
const rect = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
/** The page as the browser would lay it out: the hours from the top of the screen, seven days or one. */
function layOut(days: number) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('[data-kito-kal-seiten],[data-kito-kal-ganz]')) return rect(COLUMN, 0, days * 50, 24 * HOUR);
    if (this.matches('[data-kito-kal-zeit]')) return rect(0, 0, COLUMN + days * 50, 5000);
    return rect(0, 0, 50, 20);
  });
}

let slot: HTMLElement;
const block = (id: string) => document.querySelector<HTMLElement>(`[data-kito-kal-spalten]:not([inert]) [data-kito-kal-termin="${id}"]`)!;
const copy = () => document.querySelector<HTMLElement>('[data-kito-kal-hebt] [data-kito-kal-gehoben]');
const clock = () => document.querySelector('[data-kito-kal-ziehzeit]')?.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 5000 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 800 });
  localStorage.clear();
  forgetKitoCalEvents();
  slot = document.body.appendChild(document.createElement('div'));
  act(() => setKitoCalSlot(slot));
  useCalendarStore.setState({ events, dateRange: { start: '2026-01-01T00:00:00', end: '2028-01-01T23:59:59' }, eventsLoadError: false, selectedCalendarIds: ['a'] });
  useSettingsStore.setState({ calendarLimitHours: false, timeFormat: '24h' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  act(() => { setKitoCalSlot(null); setKitoCalShown(null); });
  slot.remove();
});

describe('where a moved event goes (r8i)', () => {
  it('lands on the quarter hours, inside the hours shown, and stays when hardly moved', () => {
    expect(minutesAfterDrag(570, 133, HOUR, 0, 1440)).toBe(675); // 9:30 -> 11:15
    expect(minutesAfterDrag(550, 20, HOUR, 0, 1440)).toBe(570); // 9:10 -> 9:30, on the quarters
    expect(minutesAfterDrag(550, 5, HOUR, 0, 1440)).toBe(550);
    expect(minutesAfterDrag(570, -9000, HOUR, 480, 1200)).toBe(480);
    expect(minutesAfterDrag(570, 9000, HOUR, 0, 1440)).toBe(1425);
  });

  it('counts days across a change of the clocks', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-01-08', '2027-01-06')).toBe(-2);
  });

  it('scrolls only near the edges, faster the nearer', () => {
    expect(scrollStep(400, 200, 700)).toBe(0);
    expect(scrollStep(205, 200, 700)).toBeLessThan(scrollStep(250, 200, 700));
    expect(scrollStep(699, 200, 700)).toBeGreaterThan(0);
  });

  it('keeps the clock of the event\'s own time zone; a whole day starts at midnight', () => {
    expect(startAfterMove(events[0], 2, 105)).toBe('2027-01-14T11:15:00');
    expect(startAfterMove(events[2], -1, 45)).toBe('2027-01-14T00:00:00');
    const far = event('Anruf', '2027-01-12T09:00:00', { timeZone: 'America/New_York', utcStart: '2027-01-12T14:00:00Z' } as Partial<CalendarEvent>);
    expect(startAfterMove(far, 0, 30)).toBe('2027-01-12T09:30:00');
  });
});

describe('moving an event in the day and the week (r8i)', () => {
  it('a long press lifts it, the finger takes it to another time, and it is saved there', async () => {
    layOut(1);
    const props = base();
    render(<KitoCalDayOf {...props} />);
    drag(block('Zahnarzt'), { x: 100, y: 740 }, 0, 133, true);
    expect(copy()).not.toBeNull();
    expect(clock()).toBe('11:15');
    expect(copy()!.querySelector('small')?.textContent).toBe('11:15 – 12:15');
    expect(block('Zahnarzt').hasAttribute('data-kito-kal-blass')).toBe(true);
    expect(isKitoCalLifted()).toBe(true);
    finger(block('Zahnarzt'), 'pointerup', 100, 873);
    expect(props.onMoveEvent).toHaveBeenCalledWith(events[0], { start: '2027-01-12T11:15:00' }, undefined, 'move');
    await act(async () => { await vi.advanceTimersByTimeAsync(300); });
    expect(copy()).toBeNull();
    expect(clock()).toBeUndefined();
    expect(document.querySelector('[data-kito-kal-blass]')).toBeNull();
    expect(isKitoCalLifted()).toBe(false);
    expect(props.onSelectEvent).not.toHaveBeenCalled();
  });

  it('goes to another day in the week', () => {
    layOut(7);
    const props = base();
    render(<KitoCalWeekOf {...props} />);
    // Tuesday is the second day, from 94 px.
    drag(block('Zahnarzt'), { x: 110, y: 740 }, 100, 0);
    expect(props.onMoveEvent).toHaveBeenCalledWith(events[0], { start: '2027-01-14T09:30:00' }, undefined, 'move');
  });

  it('put back where it was, nothing is saved; nor when the system takes the finger away', () => {
    layOut(1);
    const props = base();
    render(<KitoCalDayOf {...props} />);
    drag(block('Zahnarzt'), { x: 100, y: 740 }, 2, 3);
    rest(300);
    expect(copy()).toBeNull();
    drag(block('Zahnarzt'), { x: 100, y: 740 }, 0, 200, true);
    finger(block('Zahnarzt'), 'pointercancel', 100, 940);
    rest(300);
    expect(copy()).toBeNull();
    expect(props.onMoveEvent).not.toHaveBeenCalled();
  });

  it('what may not be changed stays, a free half hour still gets a new event, a tap opens', () => {
    layOut(7);
    const props = base();
    render(<KitoCalWeekOf {...props} />);
    drag(block('Abo'), { x: 160, y: 850 }, 0, 150);
    rest(500);
    expect(props.onMoveEvent).not.toHaveBeenCalled();
    expect(props.onCreateAtTime).not.toHaveBeenCalled();
    const free = document.querySelector('[data-kito-kal-spalten]:not([inert]) [data-kito-kal-spalte="2027-01-11"]')!;
    drag(free, { x: 60, y: 8 }, 0, 0);
    rest(500);
    expect(props.onCreateAtTime).toHaveBeenCalledTimes(1);
    finger(block('Zahnarzt'), 'click');
    expect(props.onSelectEvent).toHaveBeenCalledTimes(1);
  });

  it('at the side the page turns, and it lands on the day that is there then', () => {
    layOut(1);
    const props = base();
    const { rerender } = render(<KitoCalDayOf {...props} />);
    finger(block('Zahnarzt'), 'pointerdown', 70, 740);
    rest(KITO_CAL_PRESS_MS + 10);
    finger(block('Zahnarzt'), 'pointermove', 92, 740);
    rest(700 + 320);
    expect(props.onJump).toHaveBeenCalledTimes(1);
    expect((props.onJump.mock.calls[0] as unknown[])[0]).toEqual(new Date(2027, 0, 13));
    const root = document.querySelector('[data-kito-kal-seiten]')!;
    rerender(<KitoCalDayOf {...props} selectedDate={new Date(2027, 0, 13)} />);
    finger(root, 'pointermove', 70, 740);
    rest(40);
    finger(root, 'pointerup', 70, 740);
    expect(props.onMoveEvent).toHaveBeenCalledWith(events[0], { start: '2027-01-13T09:30:00' }, undefined, 'move');
  });

  it('a whole-day event goes to another day above the hours', () => {
    layOut(7);
    const props = base();
    render(<KitoCalWeekOf {...props} />);
    const bar = [...slot.querySelectorAll<HTMLElement>('[data-termin="Fest"]')].find((el) => !el.closest('[inert]'))!;
    // Friday is the fifth day, from 244 px.
    drag(bar, { x: 250, y: 10 }, -100, 4, true);
    expect(document.querySelector('[data-kito-kal-griff]')?.textContent).toBe('Fest');
    expect([...slot.querySelectorAll<HTMLElement>('[data-kito-kal-ziel]')].map((el) => el.dataset.kitoKalTag)).toEqual(['2027-01-13', '2027-01-14']);
    finger(bar, 'pointerup', 150, 14);
    expect(props.onMoveEvent).toHaveBeenCalledWith(events[2], { start: '2027-01-13T00:00:00' }, undefined, 'move');
  });
});

describe('moving an event in the month (r8i)', () => {
  it('a long press on its line lifts it, the day under the finger is marked, its time stays', () => {
    const props = { ...base(), windowKey: 'month:2027-01-12' };
    render(<KitoCalMonth {...props} />);
    const cell = (key: string) => document.querySelector<HTMLElement>(`[data-kito-kal-in="2027-01"] [data-kito-kal-tag="${key}"]`)!;
    const bar = document.querySelector<HTMLElement>('[data-kito-kal-in="2027-01"] [data-termin="Garten"]')!;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this === bar ? rect(100, 100, 50, 16) : this.hasAttribute('data-termin') ? rect(0, 0, 10, 10) : rect(0, 0, 350, 5000);
    });
    document.elementsFromPoint = () => [cell('2027-01-20')];
    drag(cell('2027-01-14'), { x: 110, y: 108 }, 0, 60, true);
    expect(cell('2027-01-20').hasAttribute('data-kito-kal-ziel')).toBe(true);
    expect(bar.hasAttribute('data-kito-kal-blass')).toBe(true);
    finger(cell('2027-01-14'), 'pointerup', 110, 168);
    expect(props.onMoveEvent).toHaveBeenCalledWith(events[1], { start: '2027-01-20T15:10:00' }, undefined, 'move');
    expect(props.onCreateAtTime).not.toHaveBeenCalled();
    // Beside every line: a new event, as before.
    drag(cell('2027-01-14'), { x: 110, y: 160 }, 0, 0);
    expect(props.onCreateAtTime).toHaveBeenCalledTimes(1);
  });
});
