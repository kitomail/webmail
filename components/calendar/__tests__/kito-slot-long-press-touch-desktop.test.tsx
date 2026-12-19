import { act, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarWeekView } from '../calendar-week-view';
import { CalendarDayView } from '../calendar-day-view';
import type { Calendar } from '@/lib/jmap/types';

// kitomail (12.12.2026): with a finger also in the desktop layout (iPhone across, iPad)
// an empty hour opens "New event" on a long press only; a mouse keeps Bulwark's click.

const calendars = [{ id: 'cal-1', name: 'Work', color: '#123456' }] as unknown as Calendar[];
const day = new Date(2026, 11, 11);
const common = { focus: { date: day, nonce: 0 }, rangeStart: day, rangeEnd: day, selectedDate: day, events: [], calendars, onSelectEvent: vi.fn() };
const original = window.matchMedia;

function pointer(coarse: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: query === '(pointer: coarse)' ? coarse : false,
    media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); window.matchMedia = original; });

const slot = () => document.querySelector<HTMLElement>('[role="button"][aria-label$="10:00"]') ?? document.querySelector<HTMLElement>('[role="button"][aria-label$="10 AM"]')!;

describe('desktop layout with a finger', () => {
  it('week: a tap does nothing, a long press opens a new event', () => {
    pointer(true);
    const onCreateAtTime = vi.fn();
    render(<CalendarWeekView {...common} windowKey="w" onSelectDate={vi.fn()} onCreateAtTime={onCreateAtTime} />);
    fireEvent.click(slot());
    act(() => { vi.advanceTimersByTime(300); });
    expect(onCreateAtTime).not.toHaveBeenCalled();
    fireEvent.touchStart(slot(), { touches: [{ clientX: 100, clientY: 5 }] });
    act(() => { vi.advanceTimersByTime(500); });
    expect(onCreateAtTime).toHaveBeenCalledTimes(1);
  });

  it('day: no text selection on the grid with a finger', () => {
    pointer(true);
    render(<CalendarDayView {...common} windowKey="d" onCreateAtTime={vi.fn()} />);
    const grid = document.querySelector<HTMLElement>('[role="grid"]')!;
    expect(grid.className).toContain('select-none');
    expect(grid.className).not.toContain('touch-pan-y');
  });

  it('with a mouse the click still creates (Bulwark)', () => {
    pointer(false);
    const onCreateAtTime = vi.fn();
    render(<CalendarWeekView {...common} windowKey="w" onSelectDate={vi.fn()} onCreateAtTime={onCreateAtTime} />);
    fireEvent.click(slot());
    act(() => { vi.advanceTimersByTime(300); });
    expect(onCreateAtTime).toHaveBeenCalledTimes(1);
  });
});
