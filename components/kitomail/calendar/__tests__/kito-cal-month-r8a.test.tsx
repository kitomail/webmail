import { act, fireEvent, render, screen } from '@testing-library/react';
import { addDays } from 'date-fns';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Calendar, CalendarEvent, CalendarTask } from '@/lib/jmap/types';
import { useCalendarStore } from '@/stores/calendar-store';
import { setKitoMonthForm } from '../kito-cal-form';
import { KitoCalMonth } from '../kito-cal-month';
import { keepKitoCalPlace, takeKitoCalPlace } from '../kito-cal-place';
import { monthKey } from '../kito-cal-months';
import { kitoCalShown } from '../kito-cal-shown';
import { setKitoCalSlot } from '../kito-cal-slot';
import { forgetKitoCalEvents } from '../use-kito-cal-events';

// kitomail (r8a): the calendar's month on the phone in Mizu - titles or a list. Everywhere else Bulwark's.
const phone = vi.hoisted(() => ({ value: true }));
const design = vi.hoisted(() => ({ value: 'mizu' as string | null }));
const today = vi.hoisted(() => ({ value: new Date(2027, 0, 12, 10) }));
vi.mock('@/hooks/use-kito-phone', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => phone.value }));
vi.mock('@/hooks/use-kito-design', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-design')>()), useKitoDesign: () => design.value }));
vi.mock('@/lib/timezone', async (original) => ({ ...(await original<typeof import('@/lib/timezone')>()), displayNow: () => new Date(today.value) }));

type Props = React.ComponentProps<typeof KitoCalMonth>;
const calendars = [{ id: 'a', name: 'Kalender', color: '#9B59EE' }, { id: 'f', name: 'Familie', color: '#3B82F6' }] as unknown as Calendar[];
const event = (id: string, start: string, extra: Partial<CalendarEvent> = {}) => ({
  id, title: id, start: `${start}T10:00:00`, duration: 'PT1H', calendarIds: { a: true }, showWithoutTime: false, status: 'confirmed', ...extra,
}) as unknown as CalendarEvent;
const allDay = (id: string, start: string, days: number) => event(id, start, { start: `${start}T00:00:00`, duration: `P${days}D`, showWithoutTime: true, timeZone: null } as Partial<CalendarEvent>);
const task = (id: string, due: string, progress = 'needs-action') => ({ id, title: id, due: `${due}T00:00:00`, showWithoutTime: true, calendarIds: { a: true }, progress }) as unknown as CalendarTask;

function setup(overrides: Partial<Props> = {}) {
  const props: Props = {
    focus: { date: new Date(2027, 0, 12), nonce: 0 },
    selectedDate: new Date(2027, 0, 12),
    rangeStart: new Date(2026, 11, 28),
    rangeEnd: new Date(2027, 2, 7),
    windowKey: 'month:2027-01-12',
    onExtendStart: vi.fn(),
    onExtendEnd: vi.fn(),
    onVisibleDateChange: vi.fn(),
    events: [event('Zahnarzt', '2027-01-12'), allDay('Urlaub', '2027-01-15', 5), event('Kino', '2027-01-20', { status: 'cancelled' } as Partial<CalendarEvent>)],
    calendars,
    tasks: [task('Koffer', '2027-01-12')],
    onSelectDate: vi.fn(),
    onOpenDay: vi.fn(),
    onSelectEvent: vi.fn(),
    onSelectTask: vi.fn(),
    onCreateAtTime: vi.fn(),
    onJump: vi.fn(),
    isMobile: true,
    ...overrides,
  };
  const view = render(<KitoCalMonth {...props} />);
  const day = (key: string) => document.querySelector<HTMLElement>(`[data-kito-kal-tag="${key}"]:not([data-aus])`)!;
  return { ...view, props, day };
}

/** A finger (jsdom has no PointerEvent). */
function finger(target: Element, type: string, x = 0, y = 0) {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 } });
  act(() => { target.dispatchEvent(e); });
}

/** jsdom lays nothing out: a view with a height is one that is on screen. */
const high = { value: 1 };
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => high.value });

let slot: HTMLElement;
beforeEach(() => {
  phone.value = true;
  design.value = 'mizu';
  localStorage.clear();
  act(() => setKitoMonthForm('titles'));
  forgetKitoCalEvents();
  keepKitoCalPlace(null);
  slot = document.body.appendChild(document.createElement('div'));
  useCalendarStore.setState({ dateRange: { start: '2026-01-01T00:00:00', end: '2028-01-01T23:59:59' }, eventsLoadError: false, selectedCalendarIds: ['a', 'f'] });
});
afterEach(() => {
  vi.useRealTimers();
  setKitoCalSlot(null);
  slot.remove();
});

describe('the month of its own (kitomail r8a)', () => {
  it('is Bulwark\'s on the desktop, on a tablet and in the other design', () => {
    for (const [isMobile, isPhone, skin] of [[false, false, 'mizu'], [true, false, 'mizu'], [true, true, 'kitomail']] as const) {
      phone.value = isPhone;
      design.value = skin;
      const { container, unmount } = setup({ isMobile });
      expect(container.querySelector('[data-kito-kal-monat]')).toBeNull();
      expect(container.querySelector('[role="grid"]')).not.toBeNull();
      unmount();
    }
  });

  it('starts with titles: a bar over the days of an event, its week in both halves, a ring for a task', () => {
    const { container, day } = setup();
    expect(container.querySelector('[data-kito-kal-monat]')?.getAttribute('data-kito-kal-monat')).toBe('titles');
    const bars = [...container.querySelectorAll<HTMLElement>('[data-kito-kal-in="2027-01"] [data-kito-kal-balken] > span')];
    const of = (name: string) => bars.filter((bar) => bar.textContent === name).map((bar) => [bar.style.getPropertyValue('--x'), bar.style.getPropertyValue('--b')]);
    expect(of('Zahnarzt')).toEqual([['1', '1']]);
    expect(of('Urlaub')).toEqual([['4', '3'], ['0', '2']]);
    expect(bars.find((bar) => bar.textContent === 'Koffer')?.dataset.aufgabe).toBe('');
    expect(bars.find((bar) => bar.textContent === 'Kino')?.dataset.aus).toBe('');
    expect(day('2027-01-12').getAttribute('aria-current')).toBe('date');
    expect(day('2027-01-12').getAttribute('aria-label')).toBe('Tuesday, January 12, 2027, Zahnarzt, Koffer');
  });

  it('shows a week two months share once: each month has its own days only (r8q)', () => {
    const { container } = setup({
      events: [event('Silvester', '2026-12-31'), allDay('Skifahren', '2026-12-30', 5), event('Neujahr', '2027-01-01')],
      tasks: [task('Raketen', '2026-12-31'), task('Aufräumen', '2027-01-02')],
    });
    const half = (month: string) => container.querySelector(`[data-kito-kal-in="${month}"][data-kito-kal-woche="2026-12-28"]`)!;
    const days = (month: string) => [...half(month).children].slice(0, 7).map((cell) => cell.querySelector('[data-kito-kal-zahl]')?.textContent ?? '');
    expect(days('2026-12')).toEqual(['28', '29', '30', '31', '', '', '']);
    expect(days('2027-01')).toEqual(['', '', '', '', '1', '2', '3']);
    // An event over the turn of the month is a bar in each, up to its last day and from its first.
    const bars = (month: string) => [...half(month).querySelectorAll<HTMLElement>('[data-kito-kal-balken] > span')]
      .map((bar) => [bar.textContent, bar.style.getPropertyValue('--x'), bar.style.getPropertyValue('--b')]);
    expect(bars('2026-12')).toEqual([['Skifahren', '2', '2'], ['Silvester', '3', '1'], ['Raketen', '3', '1']]);
    expect(bars('2027-01')).toEqual([['Skifahren', '4', '3'], ['Neujahr', '4', '1'], ['Aufräumen', '5', '1']]);
    // No day and no event is there twice.
    const all = [...container.querySelectorAll<HTMLElement>('[data-kito-kal-tag]')].map((el) => el.dataset.kitoKalTag);
    expect(new Set(all).size).toBe(all.length);
    expect(container.querySelector('[data-aus]')).toBeNull();
  });

  it('says how many more there are when a day is full', () => {
    const events = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => event(`t-${id}`, '2027-01-13'));
    const { container } = setup({ events, tasks: [] });
    const week = container.querySelector('[data-kito-kal-in="2027-01"][data-kito-kal-woche="2027-01-11"]')!;
    // r8y: five rows, one of them for the rest.
    expect(week.querySelectorAll('[data-kito-kal-balken] > span')).toHaveLength(4);
    expect(week.querySelector('small')?.textContent).toBe('+2');
  });

  it('shows titles where the dots of before r8e are still picked', () => {
    localStorage.setItem('kito-cal-month', 'dots');
    const { container } = setup();
    expect(container.querySelector('[data-kito-kal-balken]')).not.toBeNull();
    expect(container.querySelector('[data-kito-kal-punkte]')).toBeNull();
  });

  it('draws the weeks near the screen only and asks Bulwark for their days', () => {
    const { container, props } = setup();
    const drawn = [...container.querySelectorAll<HTMLElement>('[data-kito-kal-in]')].map((el) => el.dataset.kitoKalIn);
    expect(drawn.length).toBeLessThanOrEqual(70);
    expect(drawn).toContain('2027-01');
    // December's first day is 31 days before January: 30 are too few, 60 are enough.
    expect(props.onExtendStart).toHaveBeenCalledTimes(2);
    expect(props.onJump).not.toHaveBeenCalled();
  });

  it('tells the head at once which month it is at, and Bulwark when it has come to rest', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const { container, props } = setup();
    act(() => { vi.advanceTimersByTime(300); });
    const told = vi.mocked(props.onVisibleDateChange!);
    told.mockClear();
    const list = container.querySelector<HTMLElement>('[data-kito-kal-monat]')!;
    list.scrollTop += 5 * 142 + 46;
    fireEvent.scroll(list);
    act(() => { vi.advanceTimersByTime(20); });
    const drawn = [...container.querySelectorAll<HTMLElement>('[data-kito-kal-in]')].map((el) => el.dataset.kitoKalIn);
    expect(drawn).toContain('2027-03');
    expect(told).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(200); });
    expect(told).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenCalledWith(new Date(2027, 1, 1));
  });

  it('names a month at the head from where its name reaches the head, not before (r8b)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
    const { container, props } = setup();
    act(() => { vi.advanceTimersByTime(300); });
    const told = vi.mocked(props.onVisibleDateChange!);
    told.mockClear();
    const list = container.querySelector<HTMLElement>('[data-kito-kal-monat]')!;
    // The list starts where the week of January 12 is on screen, 283 px below the head of the month's
    // five weeks: with a part of the last one still on screen it is January.
    const move = (by: number) => {
      list.scrollTop += by;
      fireEvent.scroll(list);
      act(() => { vi.advanceTimersByTime(300); });
    };
    // The name the head says is marked in the list: it would shine through the head (r8q).
    const said = () => [...list.querySelectorAll('[data-kito-kal-name="head"]')].map((name) => name.textContent);
    expect(said()).toEqual(['January 2027']);
    move(5 * 142 - 283 - 10);
    expect(told).not.toHaveBeenCalled();
    expect(said()).toEqual(['January 2027']);
    move(10);
    expect(told).toHaveBeenCalledWith(new Date(2027, 1, 1));
    expect(said()).toEqual(['February 2027']);
  });

  it('keeps its place while it is put away as a whole, as printing does (r8d)', () => {
    let resized = () => {};
    vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { resized = cb; } observe() {} disconnect() {} });
    try {
      const { container } = setup();
      const list = container.querySelector<HTMLElement>('[data-kito-kal-monat]')!;
      const place = list.scrollTop;
      expect(monthKey(kitoCalShown()!)).toBe('2027-01');
      // Without a height the list says it is at its start. It used to load earlier months for that, without end.
      high.value = 0;
      list.scrollTop = 0;
      act(() => resized());
      fireEvent.scroll(list);
      expect(monthKey(kitoCalShown()!)).toBe('2027-01');
      high.value = 1;
      act(() => resized());
      expect(list.scrollTop).toBe(place);
      expect(monthKey(kitoCalShown()!)).toBe('2027-01');
    } finally {
      high.value = 1;
      vi.unstubAllGlobals();
    }
  });

  it('starts a window of its own where Bulwark\'s ends', () => {
    const { props } = setup({ onExtendStart: undefined, rangeStart: new Date(2027, 0, 25), rangeEnd: new Date(2028, 0, 30) });
    expect(props.onJump).toHaveBeenCalledTimes(1);
  });

  it('a tap opens the day and keeps the place, a long press makes an event there', () => {
    vi.useFakeTimers();
    const { props, day } = setup();
    fireEvent.click(day('2027-01-20'));
    expect(props.onSelectDate).toHaveBeenCalledWith(new Date(2027, 0, 20));
    expect(takeKitoCalPlace('titles')?.shown).toContain('2027-01');
    finger(day('2027-01-21'), 'pointerdown', 50, 50);
    act(() => { vi.advanceTimersByTime(499); });
    expect(props.onCreateAtTime).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(2); });
    expect(props.onCreateAtTime).toHaveBeenCalledWith(new Date(2027, 0, 21));
    // The finger lifting is no tap on what has just opened.
    finger(day('2027-01-21'), 'pointerup', 50, 50);
    const lift = new Event('touchend', { bubbles: true, cancelable: true });
    day('2027-01-21').dispatchEvent(lift);
    expect(lift.defaultPrevented).toBe(true);
    fireEvent.click(day('2027-01-21'));
    expect(props.onSelectDate).toHaveBeenCalledTimes(1);
  });

  it('scrolling is no long press', () => {
    vi.useFakeTimers();
    const { props, day } = setup();
    finger(day('2027-01-21'), 'pointerdown', 50, 50);
    finger(day('2027-01-21'), 'pointermove', 50, 70);
    act(() => { vi.advanceTimersByTime(900); });
    expect(props.onCreateAtTime).not.toHaveBeenCalled();
  });

  it('keeps the page\'s own swipe out', () => {
    const outer = vi.fn();
    render(<div onTouchEnd={outer}><KitoCalMonth {...setup().props} /></div>);
    fireEvent.touchEnd(document.querySelectorAll('[data-kito-kal-monat]')[1]);
    expect(outer).not.toHaveBeenCalled();
  });
});

describe('the month with a list (kitomail r8a)', () => {
  beforeEach(() => {
    act(() => setKitoMonthForm('list'));
    act(() => setKitoCalSlot(slot));
  });
  const inMonth = (key: string) => slot.querySelector<HTMLElement>(`div:not([inert]) > [data-kito-kal-woche] > [data-kito-kal-tag="${key}"]:not([data-aus])`)!;

  it('has the small month in the head, three pages of it, and the picked day\'s list below', () => {
    const { container, props } = setup();
    expect(slot.querySelectorAll('[data-kito-kal-bahn] > div')).toHaveLength(3);
    expect(slot.querySelectorAll('[data-kito-kal-bahn] > div[inert]')).toHaveLength(2);
    const rows = [...container.querySelectorAll<HTMLElement>('[data-kito-kal-zeile]')];
    expect(rows.map((row) => row.querySelector('b')?.textContent)).toEqual(['Zahnarzt', 'Koffer']);
    expect(rows[0].querySelector('[data-uhr]')?.textContent).toBe('10:0011:00');
    fireEvent.click(rows[0]);
    expect(props.onSelectEvent).toHaveBeenCalledWith(props.events[0], expect.anything());
    fireEvent.click(rows[1]);
    expect(props.onSelectTask).toHaveBeenCalledWith(props.tasks![0]);
    fireEvent.click(container.querySelector('[data-kito-kal-tagname]')!);
    expect(props.onOpenDay).toHaveBeenCalledWith(new Date(2027, 0, 12));
  });

  it('a tap picks the day and opens nothing', () => {
    const { props } = setup();
    fireEvent.click(inMonth('2027-01-17'));
    expect(useCalendarStore.getState().selectedDate).toEqual(new Date(2027, 0, 17));
    expect(props.onSelectDate).not.toHaveBeenCalled();
  });

  it('says which day of a longer event it is, and when there is nothing', () => {
    const { container, rerender, props } = setup({ selectedDate: new Date(2027, 0, 17) });
    expect(container.querySelector('[data-kito-kal-zeile] small')?.textContent).toContain('3/5');
    expect(container.querySelector('[data-uhr]')?.textContent).toBe('events.all_day');
    rerender(<KitoCalMonth {...props} selectedDate={new Date(2027, 0, 28)} />);
    expect(screen.getByText('events.no_events')).toBeTruthy();
  });

  it('a swipe over the list turns to the next day, one over the month to the next month', () => {
    vi.useFakeTimers();
    const { container } = setup();
    const list = container.querySelector('[data-kito-kal-liste]')!;
    finger(list, 'pointerdown', 300, 600);
    finger(list, 'pointerup', 150, 610);
    expect(useCalendarStore.getState().selectedDate).toEqual(addDays(new Date(2027, 0, 12), 1));
    const day = inMonth('2027-01-14');
    finger(day, 'pointerdown', 300, 200);
    finger(day, 'pointermove', 200, 203);
    expect(slot.querySelector<HTMLElement>('[data-kito-kal-bahn]')?.style.transform).toBe('translateX(-100px)');
    finger(day, 'pointerup', 150, 203);
    act(() => { vi.advanceTimersByTime(400); });
    expect(useCalendarStore.getState().selectedDate).toEqual(new Date(2027, 1, 1));
  });
});
