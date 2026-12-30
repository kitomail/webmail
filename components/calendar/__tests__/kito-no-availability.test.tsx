import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAttendeeAvailability } from '@/components/calendar/participant-availability';
import { useAuthStore } from '@/stores/auth-store';

// kitomail (30.12.2026): the event form shows no availability of other people and asks for none.

const asked: string[] = [];
const client = new Proxy({}, { get: (_target, name) => (...args: unknown[]) => { asked.push(`${String(name)} ${JSON.stringify(args)}`); return true; } });

describe('the availability of invited people', () => {
  beforeEach(() => { asked.length = 0; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); useAuthStore.setState({ client: null } as never); });

  it('is neither asked for nor shown', async () => {
    useAuthStore.setState({ client } as never);
    const attendees = [{ name: 'Anna', email: 'anna@example.com' }];
    const start = new Date('2027-01-12T10:00:00Z');
    const end = new Date('2027-01-12T11:00:00Z');
    const { result } = renderHook(() => useAttendeeAvailability(attendees, start, end));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(JSON.stringify(result.current)).not.toMatch(/free|busy|tentative|unknown|checking/);
    expect(asked.filter((call) => /availab|principal|request/i.test(call))).toEqual([]);
  });
});
