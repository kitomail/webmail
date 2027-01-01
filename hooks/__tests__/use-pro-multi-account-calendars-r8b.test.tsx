import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProMultiAccountCalendars } from '@/hooks/use-pro-multi-account-calendars';
import type { IJMAPClient } from '@/lib/jmap/client-interface';
import { useAccountStore, type AccountEntry } from '@/stores/account-store';
import { useAuthStore } from '@/stores/auth-store';
import { useCalendarStore } from '@/stores/calendar-store';

// kitomail (r8b, as in Bulwark 1.23.0, #2004): every login without a push stream says every 30
// seconds that it is connected. Each time the calendar loaded all calendars of all logins again.
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const calendars = vi.fn(async () => {});
const events = vi.fn(async () => {});

beforeEach(() => {
  calendars.mockClear();
  events.mockClear();
  const client = { supportsCalendars: () => true } as unknown as IJMAPClient;
  useAccountStore.setState({ accounts: ids.map((id) => ({ id, username: `${id}@example.test`, isConnected: true, hasError: false }) as unknown as AccountEntry) });
  useAuthStore.setState({ activeAccountId: 'a', client, getClientForAccount: (() => client) as never });
  useCalendarStore.setState({ fetchAllAccountsCalendars: calendars, fetchAllAccountsEvents: events } as never);
});

describe('the calendars of several logins', () => {
  it('are loaded once, not again with each sign of life', () => {
    renderHook(() => useProMultiAccountCalendars('2026-12-01T00:00:00', '2026-12-31T23:59:59'));
    expect(calendars).toHaveBeenCalledTimes(1);
    expect(events).toHaveBeenCalledTimes(1);
    for (const id of ids) act(() => useAccountStore.getState().updateAccount(id, { isConnected: true }));
    expect(calendars).toHaveBeenCalledTimes(1);
    expect(events).toHaveBeenCalledTimes(1);
  });

  it('are loaded again when a login drops out or comes back', () => {
    renderHook(() => useProMultiAccountCalendars('2026-12-01T00:00:00', '2026-12-31T23:59:59'));
    act(() => useAccountStore.getState().updateAccount('b', { isConnected: false }));
    expect(calendars).toHaveBeenCalledTimes(2);
    act(() => useAccountStore.getState().updateAccount('b', { isConnected: true }));
    expect(calendars).toHaveBeenCalledTimes(3);
  });
});
