import { act, fireEvent, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCalendarStore } from '@/stores/calendar-store';
import { useSettingsStore } from '@/stores/settings-store';
import { readKitoMonthForm, setKitoMonthForm } from '../kito-cal-form';
import { KitoCalMonth } from '../kito-cal-month';
import { weeksOfMonth, type WeekStart } from '../kito-cal-months';
import { keepKitoCalPlace, kitoCalFormMonth, takeKitoCalPlaceLeft } from '../kito-cal-place';
import { kitoCalShown } from '../kito-cal-shown';
import { layoutYears, monthColumns, monthsOfYear, yearColumns, yearDigits, yearStart } from '../kito-cal-years';

// kitomail (r8j): the calendar's year on the phone in Mizu - twelve small months, a tap opens one.
const phone = vi.hoisted(() => ({ value: true }));
vi.mock('@/hooks/use-kito-phone', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => phone.value }));
vi.mock('@/hooks/use-kito-design', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-design')>()), useKitoDesign: () => 'mizu' }));
vi.mock('@/lib/timezone', async (original) => ({ ...(await original<typeof import('@/lib/timezone')>()), displayNow: () => new Date(2027, 0, 12, 10) }));

type Props = React.ComponentProps<typeof KitoCalMonth>;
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
    events: [],
    calendars: [],
    onSelectDate: vi.fn(),
    onOpenDay: vi.fn(),
    onSelectEvent: vi.fn(),
    onJump: vi.fn(),
    isMobile: true,
    ...overrides,
  };
  const view = render(<KitoCalMonth {...props} />);
  const list = () => view.container.querySelector<HTMLElement>('[data-kito-kal-monat]')!;
  const month = (key: string) => view.container.querySelector<HTMLElement>(`[data-kito-kal-jahrmonat="${key}"]`)!;
  return { ...view, props, list, month };
}
/** Where the list is when `year` starts at the head, as the stylesheet draws it at the normal font size. */
const startOf = (year: number, middle = 2027) => {
  const years = layoutYears(middle, 1, yearColumns(window.innerWidth, 1), 1);
  return yearStart(years.find((y) => y.year === year)!, 1);
};
const scrollTo = (list: HTMLElement, top: number) => act(() => {
  list.scrollTop = top;
  fireEvent.scroll(list);
  vi.advanceTimersByTime(400);
});

const high = { value: 700 };
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => high.value });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  phone.value = true;
  window.innerWidth = 393;
  localStorage.clear();
  act(() => setKitoMonthForm('titles'));
  act(() => setKitoMonthForm('year'));
  keepKitoCalPlace(null);
  takeKitoCalPlaceLeft('year');
  useSettingsStore.setState({ fontSize: 'medium' });
  useCalendarStore.setState({ selectedDate: new Date(2027, 0, 12), dateRange: { start: '2026-01-01T00:00:00', end: '2028-01-01T23:59:59' }, eventsLoadError: false, selectedCalendarIds: [] });
  return () => { vi.useRealTimers(); };
});

describe('the arithmetic of the year', () => {
  it('has the same weeks as the month view, for every start of the week', () => {
    for (const weekStartsOn of [0, 1, 6] as WeekStart[]) {
      for (let month = 0; month < 12; month += 1) {
        const columns = monthColumns(2027, month, weekStartsOn);
        const weeks = weeksOfMonth(new Date(2027, month, 1), weekStartsOn);
        expect(columns.map((column) => column.length)).toEqual(Array(7).fill(weeks.length));
        for (const [week, first] of weeks.entries()) {
          for (let i = 0; i < 7; i += 1) {
            const day = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i);
            expect(columns[i][week]).toBe(day.getMonth() === month ? day.getDate() : '');
          }
        }
      }
    }
  });

  it('puts three months side by side on a phone, four on a wide one, fewer with large text', () => {
    expect([320, 360, 375, 393, 430, 600].map((width) => yearColumns(width, 1))).toEqual([2, 3, 3, 3, 3, 4]);
    expect([1.125, 1.25, 1.5, 1.75, 2].map((scale) => yearColumns(393, scale))).toEqual([3, 2, 2, 2, 1]);
  });

  it('makes the numbers smaller where they would touch, and never larger than the text size', () => {
    const digits = (width: number, scale: number) => yearDigits(width, yearColumns(width, scale), scale);
    expect([360, 375, 393, 430].map((width) => digits(width, 1))).toEqual([9.4, 9.9, 10, 10]);
    expect(digits(393, 1.125)).toBe(10.6);
    expect(digits(393, 2)).toBe(20);
  });

  it('a row is as high as its longest month, and the years follow one another', () => {
    const [year, next] = layoutYears(2027, 1, 3, 1, 1).slice(1);
    // 2027 from Monday on: five weeks at most in the first row, six in the second and the third.
    expect([0, 3, 6, 9].map((i) => year.months[i].top)).toEqual([60, 192, 340, 488]);
    expect(year.months[1]).toEqual({ top: 60, bottom: 60 + 32 + 4 * 16 });
    expect(year.height).toBe(488 + 32 + 5 * 16 + 20);
    expect(next.top).toBe(year.top + year.height);
    const large = layoutYears(2027, 1, 3, 1.5, 1)[1];
    expect(large.height).toBe(year.height * 1.5);
  });
});

describe('the year on the phone (kitomail r8j)', () => {
  it('shows twelve months to tap, today marked and the weekends apart, and no events', () => {
    const { list, month, props } = setup();
    expect(list().dataset.kitoKalMonat).toBe('year');
    expect(list().querySelectorAll('[data-kito-kal-jahr="2027"] button')).toHaveLength(12);
    const january = month('2027-01');
    expect(january.getAttribute('aria-label')).toBe('January 2027');
    expect(january.getAttribute('aria-current')).toBe('date');
    expect(january.querySelector('em')?.textContent).toBe('12');
    expect(list().querySelectorAll('em')).toHaveLength(1);
    // The week starts on Monday. A line for each of them, also where it has no such day.
    const columns = [...january.querySelectorAll('i')];
    expect(columns[1].textContent).toBe('\n5\n12\n19\n26');
    expect(columns.map((column) => 'frei' in column.dataset)).toEqual([false, false, false, false, false, true, true]);
    expect(month('2027-02').hasAttribute('aria-current')).toBe(false);
    expect(props.onExtendStart).not.toHaveBeenCalled();
  });

  it('a tap opens the month in the form it was last shown in', () => {
    act(() => { setKitoMonthForm('list'); setKitoMonthForm('year'); });
    const { month, container, props } = setup();
    fireEvent.click(month('2027-08'));
    expect(readKitoMonthForm()).toBe('list');
    expect(container.querySelector('[data-kito-kal-liste]')).not.toBeNull();
    expect(useCalendarStore.getState().selectedDate.getMonth()).toBe(7);
    expect(props.onVisibleDateChange).toHaveBeenCalled();
  });

  it('a tap opens the titles at that month', () => {
    const { month, list } = setup();
    fireEvent.click(month('2027-03'));
    expect(list().dataset.kitoKalMonat).toBe('titles');
    expect(kitoCalShown()).toEqual(new Date(2027, 2, 1));
  });

  it('opens at its year, names the year at the head and tells Bulwark at rest', () => {
    const { list, props } = setup();
    expect(list().scrollTop).toBe(startOf(2027));
    expect(kitoCalShown()).toEqual(new Date(2027, 0, 12));
    act(() => { list().scrollTop = startOf(2028); fireEvent.scroll(list()); vi.advanceTimersByTime(20); });
    expect(kitoCalShown()).toEqual(new Date(2028, 0, 1));
    expect([...list().querySelectorAll('[data-kito-kal-name="head"]')].map((name) => name.textContent)).toEqual(['2028']);
    expect(props.onVisibleDateChange).not.toHaveBeenCalledWith(new Date(2028, 0, 1));
    act(() => { vi.advanceTimersByTime(400); });
    expect(props.onVisibleDateChange).toHaveBeenLastCalledWith(new Date(2028, 0, 1));
  });

  it('draws the years near the screen only', () => {
    const { list } = setup();
    const drawn = () => [...list().querySelectorAll<HTMLElement>('[data-kito-kal-jahr]')].map((el) => Number(el.dataset.kitoKalJahr));
    expect(drawn()).toContain(2028);
    expect(drawn().length).toBeLessThanOrEqual(5);
    scrollTo(list(), startOf(2060));
    expect(drawn()).toContain(2060);
    expect(drawn()).not.toContain(2027);
    expect(drawn().length).toBeLessThanOrEqual(5);
  });

  it('comes from the month on screen: the menu leads back to that month, not to the picked day\'s', () => {
    act(() => setKitoMonthForm('titles'));
    const { list } = setup({ focus: { date: new Date(2027, 4, 1), nonce: 0 } });
    expect(kitoCalShown()).toEqual(new Date(2027, 0, 1));
    act(() => setKitoMonthForm('year'));
    expect(kitoCalShown()).toEqual(new Date(2027, 0, 1));
    fireEvent.click(list().querySelector('[data-kito-kal-jahrmonat="2027-10"]')!);
    act(() => setKitoMonthForm('year'));
    expect(kitoCalShown()).toEqual(new Date(2027, 9, 1));
    act(() => setKitoMonthForm('titles'));
    expect(kitoCalShown()).toEqual(new Date(2027, 9, 1));
  });

  it('Today brings its year back, and does not move when it is there', () => {
    const { list, props, rerender } = setup();
    scrollTo(list(), startOf(2030));
    rerender(<KitoCalMonth {...props} focus={{ date: new Date(2027, 0, 12), nonce: 1 }} />);
    expect(list().scrollTop).toBe(startOf(2027));
    scrollTo(list(), startOf(2027) - 40);
    rerender(<KitoCalMonth {...props} focus={{ date: new Date(2027, 0, 12), nonce: 2 }} />);
    expect(list().scrollTop).toBe(startOf(2027) - 40);
  });

  it('is left and found again at the same place; a month in another year has the way back there', () => {
    const first = setup();
    scrollTo(first.list(), startOf(2028) + 100);
    first.unmount();
    const place = takeKitoCalPlaceLeft('year')!;
    expect(place).toMatchObject({ month: '2028-01', offset: 100, away: false });
    expect(place.shown).toEqual(expect.arrayContaining([...monthsOfYear(2028), ...monthsOfYear(2029)]));
    keepKitoCalPlace(place);
    const again = setup({ selectedDate: new Date(2028, 2, 5) });
    expect(again.list().scrollTop).toBe(startOf(2028, 2028) + 100);
    again.unmount();
    keepKitoCalPlace(place);
    const later = setup({ selectedDate: new Date(2035, 2, 5) });
    expect(later.list().scrollTop).toBe(startOf(2035, 2035));
    later.unmount();
    // Back from Mail: there in any case.
    keepKitoCalPlace({ ...place, exact: '2028-01-01' });
    expect(setup({ selectedDate: new Date(2035, 2, 5) }).list().scrollTop).toBe(startOf(2028, 2035) + 100);
  });

  it('Back finds a month and the list as they were left, not at the month seen last', async () => {
    const { list, month, props } = setup();
    fireEvent.click(month('2027-06'));
    expect(kitoCalShown()).toEqual(new Date(2027, 5, 1));
    act(() => { kitoCalFormMonth.current = null; setKitoMonthForm('list'); });
    // The head as well.
    expect(props.onVisibleDateChange).toHaveBeenLastCalledWith(new Date(2027, 0, 12));
    expect(useCalendarStore.getState().selectedDate).toEqual(new Date(2027, 0, 12));
    act(() => { kitoCalFormMonth.current = null; setKitoMonthForm('titles'); });
    expect(kitoCalShown()).toEqual(new Date(2027, 0, 1));
    expect(list().dataset.kitoKalMonat).toBe('titles');
  });

  it('Back from Mail finds the month where it was, though it is drawn with the picked day first', () => {
    act(() => setKitoMonthForm('titles'));
    keepKitoCalPlace({ view: 'titles', month: '2028-05', offset: 30, shown: ['2028-05'], away: false, exact: '2028-05-01' });
    const { container } = setup();
    expect(kitoCalShown()).toEqual(new Date(2028, 4, 1));
    expect(container.querySelector('[data-kito-kal-in="2028-05"]')).not.toBeNull();
  });

  it('keeps its year when the text grows', () => {
    const { list } = setup();
    scrollTo(list(), startOf(2029) + 50);
    act(() => useSettingsStore.setState({ fontSize: 'xx-large' }));
    expect(list().style.getPropertyValue('--kal-sp')).toBe('2');
    expect(kitoCalShown()?.getFullYear()).toBe(2029);
  });

  it('is not kept for the next time', () => {
    expect(readKitoMonthForm()).toBe('year');
    expect(localStorage.getItem('kito-cal-month')).toBe('titles');
  });

  it('is Bulwark\'s month on the desktop, also when the year is picked', () => {
    phone.value = false;
    const { container } = setup({ isMobile: false });
    expect(container.querySelector('[data-kito-kal-monat]')).toBeNull();
    expect(container.querySelector('[role="grid"]')).not.toBeNull();
  });
});
