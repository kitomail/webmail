import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCalendarStore } from '../calendar-store';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import type { Calendar, CalendarEventAlert } from '@/lib/jmap/types';

// kitomail r8w (29.12.2026): one default reminder for all calendars, so a new one starts with it.

const alert: CalendarEventAlert = { '@type': 'Alert', trigger: { '@type': 'OffsetTrigger', offset: '-PT15M', relativeTo: 'start' }, action: 'display', acknowledged: null, relatedTo: null };
const cal = (id: string, extra: Partial<Calendar> = {}) => ({ id, name: id, isDefault: false, isShared: false, sortOrder: 0, defaultAlertsWithTime: null, defaultAlertsWithoutTime: null, ...extra }) as Calendar;
const createCalendar = vi.fn(async (calendar: Partial<Calendar>) => ({ ...cal('new'), ...calendar }) as Calendar);
const client = { createCalendar, getCalendarsAccountId: () => 'acct', getAccountId: () => 'acct', getAccountInfo: () => null } as unknown as IJMAPClient;

beforeEach(() => { createCalendar.mockClear(); });

describe('a new calendar', () => {
  it('gets the default reminder under an id of its own', async () => {
    useCalendarStore.setState({ calendars: [cal('home', { isDefault: true, defaultAlertsWithTime: { t1: alert } })], icalSubscriptions: [], selectedCalendarIds: [] } as never);
    await useCalendarStore.getState().createCalendar(client, { name: 'Neu' });
    const sent = createCalendar.mock.calls[0][0];
    expect(Object.values(sent.defaultAlertsWithTime!)).toEqual([alert]);
    expect(Object.keys(sent.defaultAlertsWithTime!)).not.toContain('t1');
    expect('defaultAlertsWithoutTime' in sent).toBe(false);
  });

  it('gets none in a shared account, nor when there is none', async () => {
    useCalendarStore.setState({ calendars: [cal('home', { isDefault: true, defaultAlertsWithTime: { t1: alert } })], icalSubscriptions: [], selectedCalendarIds: [] } as never);
    await useCalendarStore.getState().createCalendar(client, { name: 'Team' }, {}, 'group');
    useCalendarStore.setState({ calendars: [cal('home', { isDefault: true })] } as never);
    await useCalendarStore.getState().createCalendar(client, { name: 'Neu' });
    for (const [sent] of createCalendar.mock.calls) expect('defaultAlertsWithTime' in sent).toBe(false);
  });
});
