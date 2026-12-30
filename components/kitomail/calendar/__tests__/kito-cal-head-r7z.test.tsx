import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readKitoMonthForm, setKitoMonthForm } from '../kito-cal-form';
import { KitoCalToolbar } from '../kito-cal-toolbar';

// kitomail (r7z): the phone's calendar in Mizu has a head of its own - Mail's pill, and one row
// with the month, Today and the view menu. Everywhere else Bulwark's toolbar stays.
const phone = vi.hoisted(() => ({ value: true }));
const design = vi.hoisted(() => ({ value: 'mizu' as string | null }));
const rest = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.value,
}));
vi.mock('@/hooks/use-kito-design', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-design')>()),
  useKitoDesign: () => design.value,
}));
vi.mock('@/components/providers/kito-head-auto-hide', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/providers/kito-head-auto-hide')>()),
  kitoHeadRest: rest,
}));
vi.mock('@/components/layout/phone-header-actions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/layout/phone-header-actions')>()),
  PhoneHeaderMenu: () => null,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

type Props = React.ComponentProps<typeof KitoCalToolbar>;

function setup(overrides: Partial<Props> = {}) {
  const props: Props = {
    selectedDate: new Date(2027, 0, 12),
    viewMode: 'month',
    onPrev: vi.fn(),
    onNext: vi.fn(),
    onToday: vi.fn(),
    onViewModeChange: vi.fn(),
    onCreateEvent: vi.fn(),
    isMobile: true,
    onMenuClick: vi.fn(),
    onOpenSearch: vi.fn(),
    enableCalendarTasks: true,
    calendars: [],
    selectedCalendarIds: [],
    onToggleVisibility: vi.fn(),
    ...overrides,
  };
  // Each opened anew: on the same history entry a view is found as it was left (r8i).
  window.history.pushState(null, '');
  const view = render(<KitoCalToolbar {...props} />);
  const title = () => view.container.querySelector('[data-kito-kal-titel]');
  const select = () => view.container.querySelector<HTMLSelectElement>('[data-kito-kal-wahl]');
  return { ...view, props, title, select };
}

beforeEach(() => {
  phone.value = true;
  design.value = 'mizu';
  rest.mockClear();
});

describe('calendar head on the phone in Mizu (kitomail r7z)', () => {
  it('has Mail\'s pill and one row: month with year, Today, the view menu, no arrows', () => {
    const { container, props, title, select } = setup();
    expect(container.querySelector('[data-kito-kal-kopf] > header[data-mobile-mail-header]')).not.toBeNull();
    expect(title()?.textContent).toBe('January2027');
    // r8j: its name leads to the year.
    expect(title()?.getAttribute('aria-label')).toBe('January 2027, views.kito_month_year');
    expect(screen.queryByRole('button', { name: 'nav_prev' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'nav_next' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'views.today' }));
    expect(props.onToday).toHaveBeenCalledTimes(1);
    expect([...select()!.options].map((o) => o.value)).toEqual(['month:year', 'month:titles', 'month:list', 'week', 'day', 'agenda', 'tasks']);
    fireEvent.change(select()!, { target: { value: 'agenda' } });
    expect(props.onViewModeChange).toHaveBeenCalledWith('agenda');
  });

  it('follows what is on screen', () => {
    expect(setup({ visibleDate: new Date(2027, 2, 1) }).title()?.textContent).toBe('March2027');
  });

  it('leads back to the month by its name, from every view', () => {
    for (const viewMode of ['week', 'day', 'agenda'] as const) {
      const { props, title, unmount } = setup({ viewMode });
      expect(title()?.tagName).toBe('BUTTON');
      expect(title()?.textContent).toBe('January2027');
      expect(title()?.getAttribute('aria-label')).toBe('January 2027, back_to_month');
      fireEvent.click(title()!);
      expect(props.onViewModeChange).toHaveBeenCalledWith('month');
      unmount();
    }
    // Opened from the month: Bulwark's own way back, which knows where it came from.
    const onNavigateBack = vi.fn();
    const { props, title } = setup({ viewMode: 'day', onNavigateBack });
    fireEvent.click(title()!);
    expect(onNavigateBack).toHaveBeenCalledTimes(1);
    expect(props.onViewModeChange).not.toHaveBeenCalled();
  });

  it('the year has its number for a name and no weekdays; it is left with the month (r8j)', () => {
    localStorage.setItem('kito-cal-month', 'list');
    const { container, props, title, select, rerender, unmount } = setup();
    fireEvent.click(title()!);
    expect(readKitoMonthForm()).toBe('year');
    expect(title()?.textContent).toBe('2027');
    expect(title()?.tagName).toBe('DIV');
    expect(select()?.value).toBe('month:year');
    expect(select()?.parentElement?.querySelector('span')?.textContent).toBe('views.kito_month_year');
    expect(container.querySelector('[data-kito-kal-kopf]')?.getAttribute('data-kito-kal-form')).toBe('year');
    expect(container.querySelector('[data-kito-kal-tage]')).toBeNull();
    expect(screen.getByRole('button', { name: 'views.today' })).not.toBeNull();
    rerender(<KitoCalToolbar {...props} viewMode="week" />);
    expect(readKitoMonthForm()).toBe('list');
    rerender(<KitoCalToolbar {...props} />);
    fireEvent.change(select()!, { target: { value: 'month:year' } });
    expect(readKitoMonthForm()).toBe('year');
    unmount();
    expect(readKitoMonthForm()).toBe('list');
    setKitoMonthForm('titles');
  });

  it('Tasks have their name and no Today', () => {
    const { title } = setup({ viewMode: 'tasks' });
    expect(title()?.textContent).toBe('views.tasks');
    expect(title()?.tagName).toBe('DIV');
    expect(screen.queryByRole('button', { name: 'views.today' })).toBeNull();
  });

  it('Tasks have no weekdays, but room for their filters (r8d)', () => {
    const { container } = setup({ viewMode: 'tasks' });
    expect(container.querySelector('[data-kito-kal-kopf]')?.getAttribute('data-kito-kal-form')).toBe('tasks');
    expect(container.querySelector('[data-kito-kal-tage]')).toBeNull();
    expect(container.querySelector('[data-kito-kal-fach]')).not.toBeNull();
  });

  it('has its glass behind the row in every view of the block, and none with the search\'s results (r8q)', () => {
    const { container, props, rerender } = setup();
    const glass = () => container.querySelector('[data-kito-kal-kopf] > [data-kito-kal-glas]');
    for (const viewMode of ['month', 'week', 'day', 'agenda', 'tasks'] as const) {
      rerender(<KitoCalToolbar {...props} viewMode={viewMode} />);
      expect(glass()?.getAttribute('aria-hidden')).toBe('true');
      // It goes with the row, also where the bars are put away without a slide.
      expect(glass()?.hasAttribute('data-kito-kal-gleitet')).toBe(true);
    }
    rerender(<KitoCalToolbar {...props} mobileSearchField={<input aria-label="q" />} found />);
    expect(glass()).toBeNull();
  });

  it('brings the bars back with another view and with Today', () => {
    const { rerender, props } = setup();
    expect(rest).not.toHaveBeenCalled();
    rerender(<KitoCalToolbar {...props} viewMode="week" />);
    expect(rest).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'views.today' }));
    expect(rest).toHaveBeenCalledTimes(2);
  });

  it('keeps its row with the search open until there are results, then only the pill (r8b)', () => {
    const onCloseSearch = vi.fn();
    const { container, props, rerender } = setup({ mobileSearchField: <input aria-label="q" />, onCloseSearch });
    const head = container.querySelector('[data-kito-kal-kopf]')!;
    expect(head.hasAttribute('data-kito-kal-sucht')).toBe(true);
    expect(head.hasAttribute('data-kito-kal-suche')).toBe(false);
    expect(container.querySelector('[data-kito-kal-band]')).not.toBeNull();
    expect(container.querySelector('[data-kito-kal-tage]')).not.toBeNull();
    rerender(<KitoCalToolbar {...props} found />);
    expect(head.hasAttribute('data-kito-kal-suche')).toBe(true);
    expect(container.querySelector('[data-kito-kal-band]')).toBeNull();
    expect(container.querySelector('[data-kito-kal-tage]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'search.close' }));
    expect(onCloseSearch).toHaveBeenCalledTimes(1);
  });

  it('leaves Bulwark\'s toolbar on the desktop, on a tablet and in the other design', () => {
    phone.value = false;
    expect(setup({ isMobile: false }).container.querySelector('[data-kito-kal-kopf]')).toBeNull();
    expect(setup({ isMobile: true }).container.querySelector('[data-kito-kal-kopf]')).toBeNull();
    phone.value = true;
    design.value = 'kitomail';
    expect(setup().container.querySelector('[data-kito-kal-kopf]')).toBeNull();
  });
});

describe('the block and Bulwark (update of Bulwark)', () => {
  const dir = path.resolve(__dirname, '..');
  it('reaches Bulwark through the bridge alone', () => {
    for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && f !== 'kito-cal-bridge.ts')) {
      const from = [...readFileSync(path.join(dir, file), 'utf8').matchAll(/from "(@\/[^"]+)"/g)].map((m) => m[1]);
      expect(from.filter((f) => !f.startsWith('@/components/kitomail/calendar/')), file).toEqual([]);
    }
  });
});
