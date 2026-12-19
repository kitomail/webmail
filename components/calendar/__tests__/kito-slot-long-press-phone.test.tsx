import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarWeekView } from '../calendar-week-view';
import { CalendarDayView } from '../calendar-day-view';
import type { Calendar } from '@/lib/jmap/types';

// kitomail (12.12.2026): on the phone an empty hour opens "New event" on a long press
// (as Apple Calendar), a short tap does nothing; hours are 80 px tall. Desktop unchanged.

const calendars = [{ id: 'cal-1', name: 'Work', color: '#123456' }] as unknown as Calendar[];
const day = new Date(2026, 11, 11);
const common = {
  focus: { date: day, nonce: 0 },
  rangeStart: day,
  rangeEnd: day,
  selectedDate: day,
  events: [],
  calendars,
  onSelectEvent: vi.fn(),
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const slot = (hour: string) => document.querySelector<HTMLElement>(`[role="button"][aria-label$="${hour}"]`)!;

describe('empty hours on the phone', () => {
  it('week: a long press opens a new event at that hour', () => {
    const onCreateAtTime = vi.fn();
    render(<CalendarWeekView {...common} isMobile windowKey="w" onSelectDate={vi.fn()} onCreateAtTime={onCreateAtTime} />);
    const el = slot('10:00') ?? slot('10 AM');
    fireEvent.touchStart(el, { touches: [{ clientX: 100, clientY: 5 }] });
    act(() => { vi.advanceTimersByTime(499); });
    expect(onCreateAtTime).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(onCreateAtTime).toHaveBeenCalledTimes(1);
    expect((onCreateAtTime.mock.calls[0][0] as Date).getHours()).toBe(10);
  });

  it('day: a short tap does nothing', () => {
    const onCreateAtTime = vi.fn();
    render(<CalendarDayView {...common} isMobile windowKey="d" onCreateAtTime={onCreateAtTime} />);
    const el = slot('10:00') ?? slot('10 AM');
    fireEvent.touchStart(el, { touches: [{ clientX: 100, clientY: 5 }] });
    fireEvent.touchEnd(el, { changedTouches: [{ clientX: 100, clientY: 5 }] });
    fireEvent.click(el);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onCreateAtTime).not.toHaveBeenCalled();
  });

  it('scrolling cancels the long press', () => {
    const onCreateAtTime = vi.fn();
    render(<CalendarDayView {...common} isMobile windowKey="d" onCreateAtTime={onCreateAtTime} />);
    const el = slot('10:00') ?? slot('10 AM');
    fireEvent.touchStart(el, { touches: [{ clientX: 100, clientY: 5 }] });
    fireEvent.touchMove(el, { touches: [{ clientX: 100, clientY: 40 }] });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onCreateAtTime).not.toHaveBeenCalled();
  });

  it('hours are 80 px tall on the phone', () => {
    render(<CalendarDayView {...common} isMobile windowKey="d" onCreateAtTime={vi.fn()} />);
    expect((slot('10:00') ?? slot('10 AM')).style.height).toBe('80px');
  });

  it('desktop keeps the click and its own hour height', () => {
    const onCreateAtTime = vi.fn();
    render(<CalendarDayView {...common} windowKey="d" onCreateAtTime={onCreateAtTime} />);
    const el = slot('10:00') ?? slot('10 AM');
    expect(el.style.height).not.toBe('80px');
    fireEvent.click(el);
    act(() => { vi.advanceTimersByTime(300); });
    expect(onCreateAtTime).toHaveBeenCalledTimes(1);
  });
});
