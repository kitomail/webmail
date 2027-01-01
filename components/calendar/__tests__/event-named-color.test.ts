import { describe, expect, it } from 'vitest';
import { getEventColor, sanitizeColor } from '@/lib/calendar-event-color';
import type { Calendar, CalendarEvent } from '@/lib/jmap/types';
import { sharedCalendarColorKey, withSharedCalendarColors } from '@/lib/shared-calendar-colors';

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

// An event's colour is the viewer's own (a per-user property in JMAP
// Calendars), but in a shared calendar the viewer's calendar colour, even an
// automatically assigned one, hid it. (#2072)
describe('an event colour in a shared calendar with a local colour', () => {
  const owned = { ...calendar, isShared: true, accountId: 'owner' } as Calendar;
  const [shared] = withSharedCalendarColors([owned], { [sharedCalendarColorKey(owned)]: '#9333ea' });

  // kitomail (r8k): the calendar's colour here too, the viewer's local one.
  it('does not win over the local calendar colour', () => {
    expect(getEventColor(event('#ff8800'), shared)).toBe('#9333ea');
  });

  it('leaves events without one in the local colour', () => {
    expect(getEventColor(event(null), shared)).toBe('#9333ea');
  });
});
