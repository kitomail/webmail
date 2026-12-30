import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CalendarWeekView } from '../calendar-week-view';
import { CalendarDayView } from '../calendar-day-view';
import type { Calendar } from '@/lib/jmap/types';

// kitomail Style Guide (12.12.2026): in the Week and Day head on the phone the date is
// 23.4 px and today's circle 40 px; the desktop keeps Bulwark's sizes.

const calendars = [{ id: 'cal-1', name: 'Work', color: '#123456' }] as unknown as Calendar[];
const today = new Date();
const common = {
  focus: { date: today, nonce: 0 },
  selectedDate: today,
  events: [],
  calendars,
  onSelectEvent: vi.fn(),
  onCreateAtTime: vi.fn(),
};

const todayNumber = () => document.querySelector<HTMLElement>('[aria-current="date"]')!;

describe('date in the Week and Day head', () => {
  it('week on the phone: 23.4 px, 40 px circle', () => {
    render(<CalendarWeekView {...common} isMobile windowKey="w" rangeStart={today} rangeEnd={today} onSelectDate={vi.fn()} />);
    expect(todayNumber().className).toContain('text-[23.4px]');
    expect(todayNumber().className).toContain('w-[40px] h-[40px]');
  });
  it('day on the phone: 23.4 px, 40 px circle', () => {
    render(<CalendarDayView {...common} isMobile windowKey="d" rangeStart={today} rangeEnd={today} />);
    expect(todayNumber().className).toContain('text-[23.4px]');
    expect(todayNumber().className).toContain('w-[40px] h-[40px]');
  });
  it('desktop keeps Bulwark sizes', () => {
    render(<CalendarDayView {...common} windowKey="d" rangeStart={today} rangeEnd={today} />);
    expect(todayNumber().className).toContain('w-10 h-10 text-xl');
  });
});
