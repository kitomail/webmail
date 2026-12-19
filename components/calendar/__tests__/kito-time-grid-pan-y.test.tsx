import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CalendarWeekView } from '../calendar-week-view';
import { CalendarDayView } from '../calendar-day-view';
import type { Calendar } from '@/lib/jmap/types';

// kitomail (12.12.2026): on the phone the Day grid pans only vertically (paging by the
// swipe in calendar-app); the Week scrolls sideways itself, as in Bulwark on web1.

const calendars = [{ id: 'cal-1', name: 'Work', color: '#123456' }] as unknown as Calendar[];
const common = {
  focus: { date: new Date(2026, 11, 11), nonce: 0 },
  rangeStart: new Date(2026, 11, 7),
  rangeEnd: new Date(2026, 11, 13),
  selectedDate: new Date(2026, 11, 11),
  events: [],
  calendars,
  onSelectEvent: vi.fn(),
  onCreateAtTime: vi.fn(),
};

describe('time grids on the phone', () => {
  it('week grid keeps its own sideways scrolling on the phone (as web1)', () => {
    render(<CalendarWeekView {...common} isMobile windowKey="week:2026-12-07" onSelectDate={vi.fn()} />);
    const grid = document.querySelector<HTMLElement>('[role="grid"]')!;
    expect(grid.className).not.toContain('touch-pan-y');
    expect(grid.className).toContain('select-none');
  });
  it('day grid pans only vertically on the phone', () => {
    render(<CalendarDayView {...common} isMobile windowKey="day:2026-12-11" rangeStart={new Date(2026, 11, 11)} rangeEnd={new Date(2026, 11, 11)} />);
    const grid = document.querySelector<HTMLElement>('[role="grid"]')!;
    expect(grid.className).toContain('touch-pan-y');
  });
  it('leaves the desktop grid untouched', () => {
    render(<CalendarWeekView {...common} windowKey="week:2026-12-07" onSelectDate={vi.fn()} />);
    const grid = document.querySelector<HTMLElement>('[role="grid"]')!;
    expect(grid.className).not.toContain('touch-pan-y');
    expect(grid.hasAttribute('data-kito-phone-pan')).toBe(false);
  });
});
