import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { kitoStepsSettled, resetKitoSteps } from '@/lib/kito-steps';
import { useCalendarStore } from '@/stores/calendar-store';
import { type CalendarViewMode } from '@/stores/calendar/types';
import { leaveKitoYear } from '../kito-cal-form';
import { leaveKitoCalHour, takeKitoCalHour } from '../kito-cal-hour-kept';
import { dayKey } from '../kito-cal-months';
import { keepKitoCalPlace, kitoCalFormMonth, leaveKitoCalPlace, takeKitoCalPlace } from '../kito-cal-place';
import { KitoCalToolbar } from '../kito-cal-toolbar';

// kitomail (r8i): every view of the phone's calendar is one step for Back.
vi.mock('@/hooks/use-kito-phone', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => true }));
vi.mock('@/hooks/use-kito-design', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-design')>()), useKitoDesign: () => 'mizu' }));
vi.mock('@/components/layout/phone-header-actions', async (original) => ({ ...(await original<typeof import('@/components/layout/phone-header-actions')>()), PhoneHeaderMenu: () => null }));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

/** The calendar around its head: the view and the day are in the store. */
function Calendar({ search = false, onCloseSearch = () => {} }: { search?: boolean; onCloseSearch?: () => void }) {
  const viewMode = useCalendarStore((s) => s.viewMode) as CalendarViewMode;
  const selectedDate = useCalendarStore((s) => s.selectedDate);
  return (
    <KitoCalToolbar
      selectedDate={selectedDate}
      viewMode={viewMode}
      onPrev={() => {}}
      onNext={() => {}}
      onToday={() => {}}
      onViewModeChange={(mode) => useCalendarStore.setState({ viewMode: mode })}
      onCreateEvent={() => {}}
      isMobile
      onOpenSearch={() => {}}
      enableCalendarTasks
      mobileSearchField={search ? <input /> : null}
      onCloseSearch={onCloseSearch}
    />
  );
}
const view = () => useCalendarStore.getState().viewMode;
const day = () => dayKey(useCalendarStore.getState().selectedDate);
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const back = async () => { window.history.back(); await wait(50); };
const pick = (value: string) => act(() => { fireEvent.change(document.querySelector('[data-kito-kal-wahl]')!, { target: { value } }); });
const page = () => (window.history.state as Record<string, unknown> | null)?.page;

beforeEach(() => {
  resetKitoSteps();
  localStorage.clear();
  keepKitoCalPlace(null);
  takeKitoCalHour();
  window.history.pushState({ page: 'mail' }, '', '/mail');
  window.history.pushState({ page: 'calendar' }, '', '/calendar');
  resetKitoSteps();
  useCalendarStore.setState({ viewMode: 'month', selectedDate: new Date(2027, 0, 12) });
});
afterEach(async () => { await kitoStepsSettled(); });

describe('Back between the calendar\'s views (r8i)', () => {
  it('goes to the view before, and from the first one out of the calendar', async () => {
    render(<Calendar />);
    pick('week');
    pick('agenda');
    expect(view()).toBe('agenda');
    await back();
    expect(view()).toBe('week');
    await back();
    expect(view()).toBe('month');
    expect(page()).toBe('calendar');
    await back();
    expect(page()).toBe('mail');
  });

  it('from a day back to the month at the same place; ‹ does the same and leaves no step', async () => {
    render(<Calendar />);
    const place = { view: 'titles' as const, month: '2027-01', offset: 120, shown: ['2027-01', '2027-02'], away: false };
    const openDay = () => act(() => {
      leaveKitoCalPlace(place);
      useCalendarStore.setState({ viewMode: 'day', selectedDate: new Date(2027, 1, 3) });
    });
    openDay();
    await back();
    expect(view()).toBe('month');
    expect(takeKitoCalPlace('titles')).toEqual(place);
    openDay();
    act(() => { fireEvent.click(document.querySelector('[data-kito-kal-titel]')!); });
    await wait(50);
    expect(view()).toBe('month');
    expect(takeKitoCalPlace('titles')).toEqual(place);
    await back();
    expect(page()).toBe('mail');
  });

  it('the week comes back with its day and its time', async () => {
    useCalendarStore.setState({ viewMode: 'week' });
    render(<Calendar />);
    act(() => {
      leaveKitoCalHour(14 * 60);
      useCalendarStore.setState({ viewMode: 'day', selectedDate: new Date(2027, 0, 15) });
    });
    await back();
    expect(view()).toBe('week');
    expect(day()).toBe('2027-01-12');
    expect(takeKitoCalHour()).toBe(14 * 60);
  });

  it('turning pages is no step; both forms of the month are views', async () => {
    render(<Calendar />);
    const length = window.history.length;
    act(() => useCalendarStore.setState({ selectedDate: new Date(2027, 2, 1) }));
    expect(window.history.length).toBe(length);
    pick('month:list');
    expect(document.querySelector<HTMLSelectElement>('[data-kito-kal-wahl]')!.value).toBe('month:list');
    await back();
    expect(document.querySelector<HTMLSelectElement>('[data-kito-kal-wahl]')!.value).toBe('month:titles');
  });

  it('the year is a step: a month opened there leads back to it by ‹ and by the swipe (r8j)', async () => {
    render(<Calendar />);
    const form = () => document.querySelector<HTMLSelectElement>('[data-kito-kal-wahl]')!.value;
    const name = () => act(() => { fireEvent.click(document.querySelector('[data-kito-kal-titel]')!); });
    name();
    expect(form()).toBe('month:year');
    const place = { view: 'year' as const, month: '2028-01', offset: 40, shown: ['2028-01', '2028-02'], away: false };
    const openMonth = () => act(() => { leaveKitoCalPlace(place); leaveKitoYear(); });
    openMonth();
    expect(form()).toBe('month:titles');
    const length = window.history.length;
    name();
    await wait(50);
    expect(form()).toBe('month:year');
    expect(window.history.length).toBe(length);
    expect(takeKitoCalPlace('titles')).toBeNull();
    expect(takeKitoCalPlace('year')).toEqual(place);
    openMonth();
    // Up to the year of the month on screen, but down again to the month as it was left.
    kitoCalFormMonth.current = new Date(2028, 4, 1);
    await back();
    expect(form()).toBe('month:year');
    expect(kitoCalFormMonth.current).not.toBeNull();
    await back();
    expect(form()).toBe('month:titles');
    expect(kitoCalFormMonth.current).toBeNull();
    await back();
    expect(page()).toBe('mail');
  });

  it('‹ of the week leads to the month, also when it was opened from the year; Back leads to the year (r8j)', async () => {
    render(<Calendar />);
    const form = () => document.querySelector<HTMLSelectElement>('[data-kito-kal-wahl]')!.value;
    pick('month:year');
    pick('week');
    act(() => { fireEvent.click(document.querySelector('[data-kito-kal-titel]')!); });
    await wait(50);
    expect(form()).toBe('month:titles');
    await back();
    expect(view()).toBe('week');
    await back();
    expect(form()).toBe('month:year');
  });

  it('the year is found again when Back leads here from Mail (r8j)', async () => {
    const { unmount } = render(<Calendar />);
    pick('month:year');
    window.history.pushState({ page: 'mail again' }, '', '/mail');
    unmount();
    useCalendarStore.setState({ viewMode: 'week' });
    window.history.back();
    await wait(50);
    render(<Calendar />);
    await wait(20);
    expect(document.querySelector<HTMLSelectElement>('[data-kito-kal-wahl]')!.value).toBe('month:year');
  });

  it('back from another area it is as it was left', async () => {
    const { unmount } = render(<Calendar />);
    act(() => useCalendarStore.setState({ viewMode: 'day', selectedDate: new Date(2027, 0, 20) }));
    // Mail, and there the calendar is something else.
    window.history.pushState({ page: 'mail again' }, '', '/mail');
    unmount();
    useCalendarStore.setState({ viewMode: 'month', selectedDate: new Date(2027, 0, 12) });
    window.history.back();
    await wait(50);
    render(<Calendar />);
    await wait(20);
    expect(view()).toBe('day');
    expect(day()).toBe('2027-01-20');
  });

  it('back from another area also at the same place: the head goes before its view (r8j)', async () => {
    const place = { view: 'titles' as const, month: '2027-02', offset: 120, shown: ['2027-02', '2027-03'], away: false };
    const { unmount } = render(<Calendar />);
    window.history.pushState({ page: 'mail again' }, '', '/mail');
    act(() => { unmount(); leaveKitoCalPlace(place); });
    window.history.back();
    await wait(50);
    render(<Calendar />);
    await wait(20);
    expect(day()).toBe('2027-02-01');
    // The view is drawn before it hears of that day: it is to go there in any case.
    expect(takeKitoCalPlace('titles')).toEqual({ ...place, exact: '2027-02-01' });
  });

  it('the open search is a step', async () => {
    const onCloseSearch = vi.fn();
    render(<Calendar search onCloseSearch={onCloseSearch} />);
    await back();
    expect(onCloseSearch).toHaveBeenCalledTimes(1);
    expect(page()).toBe('calendar');
  });
});
