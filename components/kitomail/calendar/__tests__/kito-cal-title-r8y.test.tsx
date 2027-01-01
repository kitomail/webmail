import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoCalBoot } from '@/components/kitomail/calendar-boot/kito-cal-boot';
import { setKitoMonthForm } from '../kito-cal-form';
import { KitoCalTitle } from '../kito-cal-title';
import { KitoCalToolbar } from '../kito-cal-toolbar';

// kitomail (r8y): the calendar's head names the year with every month, in one line. A sheet with the
// day's number stands for Today; the word took the year's place.
const now = vi.hoisted(() => ({ value: new Date(2027, 0, 12, 10) }));
vi.mock('@/hooks/use-kito-phone', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => true }));
vi.mock('@/hooks/use-kito-design', async (original) => ({ ...(await original<typeof import('@/hooks/use-kito-design')>()), useKitoDesign: () => 'mizu' }));
vi.mock('@/lib/timezone', async (original) => ({ ...(await original<typeof import('@/lib/timezone')>()), displayNow: () => now.value }));
vi.mock('@/components/layout/phone-header-actions', async (original) => ({
  ...(await original<typeof import('@/components/layout/phone-header-actions')>()),
  PhoneHeaderMenu: () => null,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

/** jsdom lays nothing out: 13 px a letter, and as much room as the test gives. */
const room = { value: 1000 };
const widths = {
  scrollWidth: { configurable: true, get(this: HTMLElement) { return (this.textContent ?? '').length * 13; } },
  clientWidth: { configurable: true, get: () => room.value },
};
let resized: (() => void)[] = [];
beforeEach(() => {
  room.value = 1000;
  resized = [];
  now.value = new Date(2027, 0, 12, 10);
  Object.defineProperties(HTMLElement.prototype, widths);
  vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { resized.push(cb); } observe() {} unobserve() {} disconnect() {} });
  setKitoMonthForm('titles');
});
afterEach(() => {
  vi.unstubAllGlobals();
  for (const name of Object.keys(widths)) delete (HTMLElement.prototype as unknown as Record<string, unknown>)[name];
});

type Props = React.ComponentProps<typeof KitoCalToolbar>;
function head(overrides: Partial<Props> = {}) {
  const props = {
    selectedDate: new Date(2026, 11, 12), viewMode: 'month', onPrev: vi.fn(), onNext: vi.fn(), onToday: vi.fn(), onViewModeChange: vi.fn(),
    onCreateEvent: vi.fn(), isMobile: true, onMenuClick: vi.fn(), onOpenSearch: vi.fn(), calendars: [], selectedCalendarIds: [], ...overrides,
  } as Props;
  window.history.pushState(null, '');
  const view = render(<KitoCalToolbar {...props} />);
  return { ...view, props, title: () => view.container.querySelector('[data-kito-kal-titel]')! };
}
const line = (container: HTMLElement) => [...container.querySelectorAll('[data-kito-kal-mitjahr] > *')].map((part) => part.textContent);

describe('month and year in the calendar\'s head (kitomail r8y)', () => {
  it('has the year in every view with a date, and for screen readers', () => {
    for (const viewMode of ['month', 'week', 'day', 'agenda'] as const) {
      const { container, title, unmount } = head({ viewMode });
      expect(line(container)).toEqual(['December', '2026']);
      expect(title().getAttribute('aria-label')).toMatch(/^December 2026, /);
      unmount();
    }
  });

  it('shortens the month where the line is too short, and never leaves the year out', () => {
    room.value = 100;
    const { container, rerender } = render(<KitoCalTitle date={new Date(2027, 8, 1)} locale="de" />);
    expect(line(container)).toEqual(['Sept.', '2027']);
    // Every month for itself, also right after one that was too long.
    rerender(<KitoCalTitle date={new Date(2027, 2, 1)} locale="de" />);
    expect(line(container)).toEqual(['März', '2027']);
    rerender(<KitoCalTitle date={new Date(2027, 10, 1)} locale="de" />);
    expect(line(container)).toEqual(['Nov.', '2027']);
    // More room (another view's shorter name, the phone turned): the whole name again.
    room.value = 200;
    act(() => resized.forEach((cb) => cb()));
    expect(line(container)).toEqual(['November', '2027']);
    room.value = 90;
    act(() => resized.forEach((cb) => cb()));
    expect(line(container)).toEqual(['Nov.', '2027']);
  });

  it('writes a short month as the language does, never a bare number', () => {
    room.value = 1;
    for (const locale of ['el', 'lv', 'th', 'ja', 'zh', 'ko', 'cs', 'pl', 'hu', 'ar', 'fa']) {
      const { container, unmount } = render(<KitoCalTitle date={new Date(2027, 8, 1)} locale={locale} />);
      const [month, year] = line(container);
      expect(month, locale).toMatch(/\p{L}/u);
      expect(year, locale).toMatch(/\p{Nd}/u);
      unmount();
    }
  });
});

describe('Today as a sheet (kitomail r8y)', () => {
  it('shows the day\'s number and keeps its name', () => {
    const { container, props } = head();
    const button = screen.getByRole('button', { name: 'views.today' });
    expect(button.querySelector('svg text')?.textContent).toBe('12');
    expect(button.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    fireEvent.click(button);
    expect(props.onToday).toHaveBeenCalledTimes(1);
    // The next day, with the app still open.
    now.value = new Date(2027, 0, 13, 7);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(container.querySelector('[data-kito-heute] text')?.textContent).toBe('13');
  });

  it('is an empty sheet while the calendar loads: the server does not know the day', () => {
    const page = new DOMParser().parseFromString(renderToString(<KitoCalBoot text={{ title: 'Kalender', today: 'Heute' }} />), 'text/html');
    expect(page.querySelectorAll('[data-heute] > svg')).toHaveLength(4);
    expect(page.querySelector('[data-heute] text')).toBeNull();
    expect(page.body.textContent).not.toContain('Heute');
    expect(page.querySelector('[data-kito-kal-boot-seite="tasks"] [data-heute]')).toBeNull();
  });
});
