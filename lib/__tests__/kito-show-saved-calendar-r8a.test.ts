import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/browser-navigation', () => ({ apiFetch: vi.fn(async () => new Response('{}')) }));

import { useCalendarStore } from '@/stores/calendar-store';
import type { Calendar } from '@/lib/jmap/types';
import { kitoShowSavedCalendar } from '../kito-show-saved-calendar';

// kitomail (r8a): an event saved into a calendar that is not ticked was nowhere to be seen.
beforeEach(() => {
  useCalendarStore.setState({
    calendars: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 't', name: 'T', isTasksOnly: true }] as unknown as Calendar[],
    selectedCalendarIds: ['b'],
  });
});
const ticked = () => useCalendarStore.getState().selectedCalendarIds;

describe('the calendar of a saved event (kitomail r8a)', () => {
  it('is ticked again when it was not', () => {
    kitoShowSavedCalendar({ a: true });
    expect(ticked()).toEqual(['b', 'a']);
  });
  it('stays ticked when it was, and nothing else changes', () => {
    const others: (Record<string, boolean> | null | undefined)[] = [{ b: true }, { a: false }, { t: true }, { x: true }, {}, null, undefined];
    for (const ids of others) kitoShowSavedCalendar(ids);
    expect(ticked()).toEqual(['b']);
  });
});
