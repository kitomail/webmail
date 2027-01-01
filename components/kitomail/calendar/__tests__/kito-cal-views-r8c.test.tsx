import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Calendar, CalendarEvent, CalendarTask } from '@/lib/jmap/types';
import { useCalendarStore } from '@/stores/calendar-store';
import { useSettingsStore } from '@/stores/settings-store';
import { keepKitoCalHour, takeKitoCalHour, takeKitoCalHourLeft } from '../kito-cal-hour-kept';
import { keepKitoCalPlace, takeKitoCalPlaceLeft } from '../kito-cal-place';
import { kitoCalShown, setKitoCalShown } from '../kito-cal-shown';
import { KITO_HOUR_HEIGHT as HOUR } from '../kito-cal-hours';
import { setKitoCalSlot } from '../kito-cal-slot';
import { KitoCalAgendaOf, KitoCalDayOf, KitoCalWeekOf } from '../kito-cal-views';
import { forgetKitoCalEvents } from '../use-kito-cal-events';

// kitomail (r8c): the calendar's week, day and agenda on the phone in Mizu. Everywhere else Bulwark's.
const phone = vi.hoisted(() => ({ value: true }));
const design = vi.hoisted(() => ({ value: 'mizu' as string | null }));
vi.mock('@/hooks/use-kito-phone', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => phone.value }));
vi.mock('@/hooks/use-kito-design', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-design')>()), useKitoDesign: () => design.value }));
vi.mock('@/lib/timezone', async (original) => ({ ...(await original<typeof import('@/lib/timezone')>()), displayNow: () => new Date(2027, 0, 12, 10, 24) }));

const calendars = [{ id: 'a', name: 'Kalender', color: '#9B59EE' }, { id: 'f', name: 'Familie', color: '#3B82F6' }] as unknown as Calendar[];
const event = (id: string, start: string, extra: Partial<CalendarEvent> = {}) => ({
  id, title: id, start, duration: 'PT1H', calendarIds: { a: true }, showWithoutTime: false, status: 'confirmed', ...extra,
}) as unknown as CalendarEvent;
const allDay = (id: string, start: string, days = 1) => event(id, `${start}T00:00:00`, { duration: `P${days}D`, showWithoutTime: true, timeZone: null } as Partial<CalendarEvent>);
const task = (id: string, due: string, progress = 'needs-action') => ({ id, title: id, due: `${due}T00:00:00`, showWithoutTime: true, calendarIds: { a: true }, progress }) as unknown as CalendarTask;

const events = [
  event('Zahnarzt', '2027-01-12T09:30:00'),
  allDay('Urlaub', '2027-01-15', 5),
  event('Garten', '2027-01-14T15:00:00', { duration: 'PT4H' }),
  event('Kurs', '2027-01-14T16:00:00'),
  event('Lesen', '2027-01-14T16:00:00'),
  event('Absage', '2027-01-16T11:00:00', { status: 'cancelled' } as Partial<CalendarEvent>),
];
const tasks = [task('Koffer', '2027-01-12')];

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
  tasks,
  onSelectDate: vi.fn(),
  onOpenDay: vi.fn(),
  onSelectEvent: vi.fn(),
  onSelectTask: vi.fn(),
  onToggleTaskComplete: vi.fn(),
  onCreateAtTime: vi.fn(),
  onCreateAllDay: vi.fn(),
  onJump: vi.fn(),
  isMobile: true,
});
const week = (overrides = {}) => { const props = { ...base(), ...overrides }; return { props, ...render(<KitoCalWeekOf {...props} />) }; };
const oneDay = (overrides = {}) => { const props = { ...base(), ...overrides }; return { props, ...render(<KitoCalDayOf {...props} />) }; };
const agenda = (overrides = {}) => { const props = { ...base(), windowKey: 'agenda:2027-01-12', ...overrides }; return { props, ...render(<KitoCalAgendaOf {...props} />) }; };

/** A finger (jsdom has no PointerEvent). */
function finger(target: Element, type: string, x = 0, y = 0) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 } });
  act(() => { target.dispatchEvent(e); });
}
function swipe(target: Element, from: number, to: number) {
  finger(target, 'pointerdown', from, 300);
  finger(target, 'pointermove', (from + to) / 2, 302);
  finger(target, 'pointerup', to, 302);
  act(() => { vi.advanceTimersByTime(400); });
}

/** jsdom lays nothing out: a view with a height is one that is on screen. */
const high = { value: 1 };
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => high.value });

let slot: HTMLElement;
const onScreen = '[data-kito-kal-spalten]:not([inert])';
const columns = () => [...document.querySelectorAll<HTMLElement>(`${onScreen} [data-kito-kal-spalte]`)].map((el) => el.dataset.kitoKalSpalte);
const block = (id: string) => document.querySelector<HTMLElement>(`${onScreen} [data-kito-kal-termin="${id}"]`)!;
/** In the head, on the page on screen. */
const inHead = (selector: string) => [...slot.querySelectorAll<HTMLElement>(selector)].filter((el) => !el.closest('[inert]'));
const inStrip = (key: string) => inHead(`[data-kito-kal-tag="${key}"]`)[0];

beforeEach(() => {
  phone.value = true;
  design.value = 'mizu';
  localStorage.clear();
  forgetKitoCalEvents();
  keepKitoCalHour(null);
  slot = document.body.appendChild(document.createElement('div'));
  act(() => setKitoCalSlot(slot));
  useCalendarStore.setState({ dateRange: { start: '2026-01-01T00:00:00', end: '2028-01-01T23:59:59' }, eventsLoadError: false, selectedCalendarIds: ['a', 'f'] });
  useSettingsStore.setState({ calendarLimitHours: false, timeFormat: '24h' });
});
afterEach(() => {
  vi.useRealTimers();
  act(() => { setKitoCalSlot(null); setKitoCalShown(null); });
  slot.remove();
});

describe('the views of their own (kitomail r8c)', () => {
  it('are Bulwark\'s on the desktop, on a tablet and in the other design', () => {
    for (const [isMobile, isPhone, skin] of [[false, false, 'mizu'], [true, false, 'mizu'], [true, true, 'kitomail']] as const) {
      phone.value = isPhone;
      design.value = skin;
      for (const view of [week, oneDay, agenda]) {
        const { container, unmount } = view({ isMobile });
        expect(container.querySelector('[data-kito-kal-zeit],[data-kito-kal-agenda]')).toBeNull();
        expect(slot.childElementCount).toBe(0);
        unmount();
      }
    }
  });
});

describe('the week', () => {
  it('has all seven days, in the head and in the hours, with the weeks beside it', () => {
    week();
    expect(columns()).toEqual([11, 12, 13, 14, 15, 16, 17].map((day) => `2027-01-${day}`));
    expect(inHead('[data-kito-kal-tag]').map((el) => el.dataset.kitoKalTag)).toEqual(columns());
    expect(document.querySelectorAll('[data-kito-kal-spalten]')).toHaveLength(3);
    expect(document.querySelectorAll('[data-kito-kal-spalten][inert]')).toHaveLength(2);
    expect(document.querySelectorAll('[data-kito-kal-jetzt]')).toHaveLength(1);
  });

  it('marks the picked day in the week on screen alone', () => {
    week();
    expect([...slot.querySelectorAll<HTMLElement>('[data-gewaehlt]')].map((el) => el.dataset.kitoKalTag)).toEqual(['2027-01-12']);
    expect(inStrip('2027-01-12').getAttribute('aria-label')).toBe('Tuesday, January 12, 2027, Zahnarzt, Koffer');
  });

  it('puts an event at its time, by its length', () => {
    week();
    expect(block('Zahnarzt').style.getPropertyValue('--o')).toBe(`${9.5 * HOUR + 1}px`);
    expect(block('Zahnarzt').style.getPropertyValue('--h')).toBe(`${HOUR - 2}px`);
    expect(block('Zahnarzt').getAttribute('aria-label')).toBe('Zahnarzt, 09:30 – 10:30');
    expect(block('Absage').dataset.aus).toBe('');
    expect(block('Garten').dataset.lang).toBe('');
  });

  it('counts what has no room; a tap there opens the day at that time', () => {
    const { props } = week();
    const more = document.querySelector<HTMLElement>(`${onScreen} [data-mehr]`)!;
    expect(more.textContent).toBe('+2');
    expect(more.getAttribute('aria-label')).toBe('Kurs, Lesen');
    fireEvent.click(more);
    expect(props.onOpenDay).toHaveBeenCalledWith(new Date(2027, 0, 14));
    expect(takeKitoCalHour()).toBe(16 * 60);
  });

  it('has whole days and tasks under its days, three lines at most', () => {
    const { props, unmount } = week();
    const bars = () => inHead('[data-kito-kal-ganz] > button');
    expect(bars().map((bar) => [bar.textContent, bar.style.getPropertyValue('--x'), bar.style.getPropertyValue('--b')])).toEqual([['Urlaub', '4', '3'], ['Koffer', '1', '1']]);
    fireEvent.click(bars()[0]);
    expect(props.onSelectEvent).toHaveBeenCalledWith(events[1], expect.anything());
    fireEvent.click(bars()[1]);
    expect(props.onSelectTask).toHaveBeenCalledWith(tasks[0]);
    unmount();
    const full = week({ events: ['a', 'b', 'c', 'd', 'e'].map((id) => allDay(id, '2027-01-13')), tasks: [] });
    expect(bars()).toHaveLength(3);
    expect(bars()[2].textContent).toBe('+3');
    fireEvent.click(bars()[2]);
    expect(full.props.onOpenDay).toHaveBeenCalledWith(new Date(2027, 0, 13));
  });

  it('a tap on a day opens it, a swipe takes the head and the hours along', () => {
    vi.useFakeTimers();
    const { props, container } = week();
    fireEvent.click(inStrip('2027-01-15'));
    expect(props.onOpenDay).toHaveBeenCalledWith(new Date(2027, 0, 15));
    const hours = container.querySelector('[data-kito-kal-seiten]')!;
    finger(hours, 'pointerdown', 300, 400);
    finger(hours, 'pointermove', 200, 402);
    expect([...document.querySelectorAll<HTMLElement>('[data-kito-kal-bahn]')].map((el) => el.style.transform)).toEqual(['translateX(-100px)', 'translateX(-100px)']);
    finger(hours, 'pointerup', 100, 402);
    act(() => { vi.advanceTimersByTime(400); });
    expect(props.onJump).toHaveBeenCalledTimes(1);
    expect(props.onJump).toHaveBeenCalledWith(new Date(2027, 0, 19));
    swipe(inStrip('2027-01-13'), 100, 300);
    expect(props.onJump).toHaveBeenLastCalledWith(new Date(2027, 0, 5));
  });

  it('says the time it was at, not the one left when its room in the head has gone (r8j)', () => {
    const { container, unmount } = week();
    const view = container.querySelector<HTMLElement>('[data-kito-kal-zeit]')!;
    takeKitoCalHourLeft();
    view.scrollTop = 10 * HOUR;
    fireEvent.scroll(view);
    // The browser corrects it as the view gets shorter; the event for that comes too late.
    view.scrollTop = 9 * HOUR;
    unmount();
    const late = takeKitoCalHourLeft()!;
    expect(late).toBeGreaterThan(10 * 60 - 1);
  });

  it('a long press makes an event at that half hour, with its end', () => {
    vi.useFakeTimers();
    useSettingsStore.setState({ defaultEventLength: 60 } as never);
    const { props } = week();
    const column = document.querySelector(`${onScreen} [data-kito-kal-spalte="2027-01-13"]`)!;
    finger(column, 'pointerdown', 150, 12.6 * HOUR);
    act(() => { vi.advanceTimersByTime(600); });
    expect(props.onCreateAtTime).toHaveBeenCalledWith(new Date(2027, 0, 13, 12, 30), new Date(2027, 0, 13, 13, 30));
  });

  it('asks Bulwark for the weeks beside it', () => {
    const { props } = week({ rangeStart: new Date(2027, 0, 11), rangeEnd: new Date(2027, 0, 17) });
    expect(props.onExtendStart).toHaveBeenCalled();
    expect(props.onExtendEnd).toHaveBeenCalled();
    expect(props.onJump).not.toHaveBeenCalled();
  });
});

describe('the day', () => {
  it('has the week, the date and its whole days in the head, the time under the title', () => {
    const { rerender, props } = oneDay();
    expect(columns()).toEqual(['2027-01-12']);
    expect(slot.querySelector('[data-kito-kal-datum] > span')?.textContent).toBe('Tuesday, January 12, 2027');
    expect(block('Zahnarzt').querySelector('small')?.textContent).toBe('09:30 – 10:30');
    expect(slot.querySelector('[data-kito-kal-ganztag]')?.textContent).toBe('Koffer');
    rerender(<KitoCalDayOf {...props} selectedDate={new Date(2027, 0, 14)} />);
    expect(slot.querySelector('[data-kito-kal-ganztag]')).toBeNull();
    expect(document.querySelector(`${onScreen} [data-mehr]`)).toBeNull();
    // Three beside each other have room for the start alone.
    expect([...document.querySelectorAll(`${onScreen} small`)].map((el) => el.textContent)).toEqual(['15:00', '16:00', '16:00'].map((time) => expect.stringContaining(time)));
  });

  it('a task can be ticked off in the head, or opened', () => {
    const { props } = oneDay();
    fireEvent.click(slot.querySelector('[data-haken]')!);
    expect(props.onToggleTaskComplete).toHaveBeenCalledWith(tasks[0]);
    expect(props.onSelectTask).not.toHaveBeenCalled();
    fireEvent.click(slot.querySelector('[data-aufgabe] span')!);
    expect(props.onSelectTask).toHaveBeenCalledWith(tasks[0]);
  });

  it('turns to the next day by a swipe over the hours, the date and the whole days, once each', () => {
    vi.useFakeTimers();
    const outer = vi.fn();
    const props = base();
    const { container } = render(<div onTouchStart={outer} onTouchEnd={outer}><KitoCalDayOf {...props} /></div>);
    const places = [container.querySelector('[data-kito-kal-seiten]')!, slot.querySelector('[data-kito-kal-datum]')!, slot.querySelector('[data-kito-kal-ganztag]')!];
    for (const [i, place] of places.entries()) {
      swipe(place, 300, 100);
      expect(props.onJump).toHaveBeenCalledTimes(i + 1);
      expect(props.onJump).toHaveBeenLastCalledWith(new Date(2027, 0, 13));
      // The page has a swipe of its own (calendar-app.tsx), which must not turn the day a second time.
      fireEvent.touchStart(place);
      fireEvent.touchEnd(place);
    }
    expect(outer).not.toHaveBeenCalled();
    swipe(inStrip('2027-01-14'), 300, 100);
    expect(props.onJump).toHaveBeenLastCalledWith(new Date(2027, 0, 19));
  });
});

describe('the agenda', () => {
  const sections = () => [...document.querySelectorAll<HTMLElement>('[data-kito-kal-abschnitt]')].map((el) => el.dataset.kitoKalAbschnitt);

  it('has the days with something on, and today', () => {
    const { container, props } = agenda({ events: events.slice(1) });
    expect(sections()).toEqual([12, 14, 15, 16, 17, 18, 19].map((day) => `2027-01-${day}`));
    expect(container.querySelector('[data-kito-kal-tagzeile]')?.textContent).toMatch(/^events\.today_header.*Jan.* 12/);
    expect(screen.getByText('events.no_events')).toBeTruthy();
    fireEvent.click(container.querySelector('[data-kito-kal-zeile]')!);
    expect(props.onSelectEvent).toHaveBeenCalledWith(events[2], expect.anything());
  });

  it('marks the day at the head as it scrolls, and tells Bulwark when it has come to rest', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const { container, props } = agenda();
    act(() => { vi.advanceTimersByTime(300); });
    vi.mocked(props.onVisibleDateChange).mockClear();
    const list = container.querySelector<HTMLElement>('[data-kito-kal-agenda]')!;
    const section = container.querySelector('[data-kito-kal-abschnitt="2027-01-15"]')!;
    // January 12 has one event, January 14 three.
    list.scrollTop = 42 + 66 + 42 + 3 * 66 + 5;
    fireEvent.scroll(list);
    act(() => { vi.advanceTimersByTime(20); });
    expect(kitoCalShown()).toEqual(new Date(2027, 0, 15));
    expect(slot.querySelector<HTMLElement>('[data-gewaehlt]')?.dataset.kitoKalTag).toBe('2027-01-15');
    expect(props.onVisibleDateChange).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); });
    expect(props.onVisibleDateChange).toHaveBeenLastCalledWith(new Date(2027, 0, 15));
    expect(section.isConnected).toBe(true);
  });

  it('says where it was as it goes, and opens there again for Back (r8j)', () => {
    keepKitoCalPlace(null);
    const first = agenda();
    const list = first.container.querySelector<HTMLElement>('[data-kito-kal-agenda]')!;
    const top = 42 + 66 + 42 + 3 * 66 + 5;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    act(() => { list.scrollTop = top; fireEvent.scroll(list); vi.advanceTimersByTime(20); });
    first.unmount();
    const place = takeKitoCalPlaceLeft('agenda')!;
    expect(place).toMatchObject({ view: 'agenda', exact: '2027-01-15', offset: 5 });
    keepKitoCalPlace(place);
    const again = agenda();
    expect(again.container.querySelector<HTMLElement>('[data-kito-kal-agenda]')!.scrollTop).toBe(top);
    expect(again.props.onJump).toHaveBeenCalledWith(new Date(2027, 0, 15));
    // Bulwark went there too: the list stays.
    again.rerender(<KitoCalAgendaOf {...again.props} selectedDate={new Date(2027, 0, 15)} focus={{ date: new Date(2027, 0, 15), nonce: 1 }} />);
    expect(again.container.querySelector<HTMLElement>('[data-kito-kal-agenda]')!.scrollTop).toBe(top);
  });

  it('goes to the day picked in the head', () => {
    const { props } = agenda();
    fireEvent.click(inStrip('2027-01-16'));
    expect(props.onJump).toHaveBeenCalledWith(new Date(2027, 0, 16));
  });

  it('asks for the month before once when it opens', () => {
    const { props, rerender } = agenda({ rangeStart: new Date(2027, 0, 12), rangeEnd: new Date(2027, 1, 11) });
    expect(props.onExtendStart).toHaveBeenCalledTimes(1);
    // Bulwark has added its 30 days and loaded them: that is enough.
    for (const isLoading of [true, false]) rerender(<KitoCalAgendaOf {...props} rangeStart={new Date(2026, 11, 13)} isLoading={isLoading} />);
    expect(props.onExtendStart).toHaveBeenCalledTimes(1);
  });
});
