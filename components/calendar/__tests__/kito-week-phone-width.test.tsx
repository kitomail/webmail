import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarWeekView } from '../calendar-week-view';
import type { Calendar } from '@/lib/jmap/types';

// kitomail (11.12.2026): on a 393 px iPhone the week shows three whole days and the
// gutter is exactly the 40 px the columns are computed with (Bulwark's fixed 120 px
// columns and a rem-wide gutter cut the third day off).

const calendars = [{ id: 'cal-1', name: 'Work', color: '#123456' }] as unknown as Calendar[];
let clientWidth: PropertyDescriptor | undefined;

beforeEach(() => {
  clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 393 });
});
afterEach(() => {
  if (clientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', clientWidth);
});

describe('week view on the phone', () => {
  it('fits three whole days beside a 40 px gutter', () => {
    render(
      <CalendarWeekView
        isMobile
        focus={{ date: new Date(2026, 11, 11), nonce: 0 }}
        windowKey="week:2026-12-07"
        rangeStart={new Date(2026, 11, 7)}
        rangeEnd={new Date(2026, 11, 13)}
        selectedDate={new Date(2026, 11, 11)}
        events={[]}
        calendars={calendars}
        onSelectDate={vi.fn()}
        onSelectEvent={vi.fn()}
        onCreateAtTime={vi.fn()}
      />,
    );
    const strip = document.querySelector<HTMLElement>('[role="grid"] > div')!;
    const width = parseFloat(strip.style.width);
    // 40 px gutter + 7 days of (393 − 40) / 3
    expect(width).toBeCloseTo(40 + 7 * (353 / 3), 1);
    const gutters = [...document.querySelectorAll<HTMLElement>('[role="grid"] .sticky.start-0')];
    expect(gutters.length).toBeGreaterThan(0);
    for (const g of gutters) expect(g.style.width).toBe('40px');
  });
});
