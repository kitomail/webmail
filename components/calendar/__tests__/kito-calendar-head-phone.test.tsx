import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CalendarToolbar } from '../calendar-toolbar';

// kitomail (10./11.12.2026, variant 2a): on the phone the calendar wears
// Mail's head pill; below it the month in large type, the view as a pill that
// opens a sheet, and ‹ Today ›.
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/components/layout/phone-header-actions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/components/layout/phone-header-actions')>()),
  PhoneHeaderMenu: () => null,
}));
vi.mock('@/components/layout/account-switcher', () => ({ AccountSwitcher: () => null }));

function renderToolbar(overrides: Partial<React.ComponentProps<typeof CalendarToolbar>> = {}) {
  const props = {
    selectedDate: new Date(2026, 11, 10),
    viewMode: 'month' as const,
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
  const view = render(<CalendarToolbar {...props} />);
  return { ...view, props };
}

describe('calendar head on the phone (kitomail)', () => {
  it('uses Mail\'s head pill: ☰ opens the calendar drawer, the field opens search', () => {
    const { container, props } = renderToolbar();
    expect(container.querySelector('[data-kito-cal-head] header[data-mobile-mail-header]')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-sidebar-toggle]')!);
    expect(props.onMenuClick).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'search.title' }));
    expect(props.onOpenSearch).toHaveBeenCalledTimes(1);
  });

  it('shows the month large with the year apart, the view pill and ‹ Today ›', () => {
    const { container } = renderToolbar();
    expect(container.querySelector('[data-kito-cal-title]')?.textContent).toBe('December 2026');
    expect(container.querySelector('[data-kito-cal-year]')?.textContent).toBe('2026');
    expect(container.querySelector('[data-kito-cal-view-btn]')?.textContent).toContain('views.month');
    const steps = container.querySelector('[data-kito-cal-steps]')!;
    expect(steps.querySelector('[data-kito-cal-today]')).not.toBeNull();
    // The calendar filter is in ⋮ now, not a round button.
    expect(container.querySelector('[data-kito-cal-pick]')).toBeNull();
  });

  it('follows the scrolled month in the title', () => {
    const { container } = renderToolbar({ visibleDate: new Date(2027, 0, 12) });
    expect(container.querySelector('[data-kito-cal-title]')?.textContent).toBe('January 2027');
  });

  it('picks the view in Apple\'s pop-up menu (a native select over the pill)', () => {
    const { container, props } = renderToolbar();
    const select = container.querySelector('[data-kito-cal-view-btn] select') as HTMLSelectElement;
    expect(select.value).toBe('month');
    expect(select.options).toHaveLength(5);
    fireEvent.change(select, { target: { value: 'week' } });
    expect(props.onViewModeChange).toHaveBeenCalledWith('week');
  });

  it('keeps only the pill while searching, with ← back', () => {
    const onCloseSearch = vi.fn();
    const { container } = renderToolbar({ mobileSearchField: <input aria-label="field" />, onCloseSearch });
    expect(container.querySelector('[data-kito-cal-nav]')).toBeNull();
    expect(container.querySelector('[data-kito-cal-view-btn]')).toBeNull();
    expect(container.querySelector('[data-kito-cal-title]')).toBeNull();
    expect(container.querySelector('[data-kito-search-field] input')).not.toBeNull();
    fireEvent.click(container.querySelector('[data-kito-search-back]')!);
    expect(onCloseSearch).toHaveBeenCalledTimes(1);
  });

  it('names Tasks in the pill and has no date row there', () => {
    const { container } = renderToolbar({ viewMode: 'tasks', onOpenSearch: undefined });
    expect(container.querySelector('header[data-mobile-mail-header]')?.textContent).toContain('views.tasks');
    expect(container.querySelector('[data-kito-cal-title]')).toBeNull();
    expect(container.querySelector('[data-kito-cal-today]')).toBeNull();
    // The way back to the other views.
    expect(container.querySelector('[data-kito-cal-view-btn]')?.textContent).toContain('views.tasks');
  });
});
