import { describe, expect, it } from 'vitest';
import { getEventColor, sanitizeColor } from '../event-card';
import type { Calendar, CalendarEvent } from '@/lib/jmap/types';

const calendar = { id: 'c1', name: 'Work', color: '#00aa00' } as Calendar;
const event = (color: string | null) => ({ id: 'e1', color }) as CalendarEvent;

// kitomail (r8k): an event is shown in its calendar's colour, whatever colour of its own it has.
describe('the colour of an event', () => {
  it('is its calendar\'s', () => {
    for (const own of [null, 'red', '#ef4444', 'url(x)']) expect(getEventColor(event(own), calendar)).toBe('#00aa00');
    expect(getEventColor(event('red'), { ...calendar, color: null } as Calendar)).toBe('#9B59EE');
  });

  it('is its own only where its calendar is not known', () => {
    expect(getEventColor(event('red'))).toBe('#ff0000');
    expect(getEventColor(event(null))).toBe('#9B59EE');
  });

  it('may be given as a CSS name (JSCalendar color, iCalendar COLOR)', () => {
    expect(sanitizeColor(' teal ')).toBe('#008080');
    expect(sanitizeColor('RebeccaPurple')).toBe('#663399');
  });
});
