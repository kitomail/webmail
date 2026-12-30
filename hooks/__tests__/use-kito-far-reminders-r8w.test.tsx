import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCalendarAlerts } from '../use-calendar-alerts';
import { useAuthStore } from '@/stores/auth-store';
import { useCalendarNotificationStore } from '@/stores/calendar-notification-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { useSettingsStore } from '@/stores/settings-store';
import { useToastStore } from '@/stores/toast-store';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { CalendarEvent } from '@/lib/jmap/types';

// kitomail r8w (29.12.2026): „2 Tage vorher“ and „1 Woche vorher“ came only while the calendar
// showed that week, and for up to five minutes after a change of account the previous account's
// events could still remind.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const event = (id: string, startMs: number, offset: string): CalendarEvent => ({
  id, uid: `uid-${id}`, title: `Termin ${id}`, start: new Date(startMs).toISOString().slice(0, 19), utcStart: new Date(startMs).toISOString(),
  duration: 'PT1H', timeZone: 'UTC', calendarIds: { c1: true }, useDefaultAlerts: false,
  alerts: { a1: { '@type': 'Alert', action: 'display', trigger: { '@type': 'OffsetTrigger', offset, relativeTo: 'start' } } },
}) as unknown as CalendarEvent;
/** Answers as the server does: what lies in the asked range. */
function clientWith(events: CalendarEvent[]) {
  const queryCalendarEvents = vi.fn(async ({ after, before }: { after: string; before: string }) =>
    events.filter((e) => e.utcStart! < before && e.utcStart! >= after));
  return { queryCalendarEvents, getAccountId: () => 'own' } as unknown as IJMAPClient & { queryCalendarEvents: typeof queryCalendarEvents };
}
const titles = () => useToastStore.getState().toasts.map((t) => t.title);
const go = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-14T08:00:00Z'));
  useToastStore.setState({ toasts: [] });
  useCalendarNotificationStore.getState().clearAll();
  useSettingsStore.setState({ calendarNotificationsEnabled: true, calendarNotificationSound: false, enableCalendarTasks: false });
  useCalendarStore.setState({ events: [], calendars: [], supportsCalendar: true });
  useAuthStore.setState({ isAuthenticated: true, client: null });
});
afterEach(() => { vi.useRealTimers(); });

describe('reminders more than a day ahead', () => {
  it('a week before and two days before come on time, with the calendar closed', async () => {
    const now = Date.now();
    const client = clientWith([event('woche', now + 7 * DAY + 10 * MINUTE, '-P1W'), event('zwei', now + 2 * DAY + 20 * MINUTE, '-P2D'), event('bald', now + 3 * DAY, '-PT15M')]);
    useAuthStore.setState({ client });
    renderHook(() => useCalendarAlerts());
    await go(9 * MINUTE);
    expect(titles()).toEqual([]);
    await go(2 * MINUTE);
    expect(titles()).toEqual(['Termin woche']);
    await go(10 * MINUTE);
    expect(titles()).toEqual(['Termin woche', 'Termin zwei']);
  });

  it('asks the server once an hour, not with every check', async () => {
    const client = clientWith([]);
    useAuthStore.setState({ client });
    renderHook(() => useCalendarAlerts());
    await go(59 * MINUTE);
    const far = () => client.queryCalendarEvents.mock.calls.filter(([range]) => Date.parse(range.before) - Date.parse(range.after) > 2 * DAY).length;
    expect(far()).toBe(1);
    await go(10 * MINUTE);
    expect(far()).toBe(2);
  });
});

describe('a change of account', () => {
  it('forgets the previous account\'s events at once', async () => {
    const now = Date.now();
    const first = clientWith([event('fremd', now + 17 * MINUTE, '-PT15M'), event('fremd-fern', now + 2 * DAY + 2 * MINUTE, '-P2D')]);
    useAuthStore.setState({ client: first });
    renderHook(() => useCalendarAlerts());
    await go(MINUTE);
    act(() => { useAuthStore.setState({ client: clientWith([]) }); });
    await go(5 * MINUTE);
    expect(titles()).toEqual([]);
  });

  it('nor after signing out and someone else signing in', async () => {
    const now = Date.now();
    useAuthStore.setState({ client: clientWith([event('fremd', now + 17 * MINUTE, '-PT15M')]) });
    renderHook(() => useCalendarAlerts());
    await go(MINUTE);
    act(() => { useAuthStore.setState({ isAuthenticated: false, client: null }); });
    await go(10_000);
    act(() => { useAuthStore.setState({ isAuthenticated: true, client: clientWith([event('eigen', now + 18 * MINUTE, '-PT15M')]) }); });
    await go(5 * MINUTE);
    expect(titles()).toEqual(['Termin eigen']);
  });
});
