import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { EventModal } from '../event-modal';
import type { Calendar, CalendarEvent } from '@/lib/jmap/types';

// kitomail (r8k): an event has its calendar's colour. The editor offers none of its own (Bulwark's
// #1668), and leaves one that is there, e.g. from another app, as it is.

vi.mock('../participant-availability', () => ({ ParticipantAvailability: () => null }));

const rights = {
  mayReadFreeBusy: true, mayReadItems: true, mayWriteAll: true, mayWriteOwn: true,
  mayUpdatePrivate: true, mayRSVP: true, mayShare: true, mayDelete: true,
};
const own = { id: 'own', name: 'Personal', color: '#123456', isDefault: true, myRights: rights } as unknown as Calendar;

const event = {
  id: 'e1', uid: 'u1', '@type': 'Event', title: 'Dentist', description: '', start: '2026-11-20T10:00:00',
  duration: 'PT1H', timeZone: 'Europe/Berlin', showWithoutTime: false, calendarIds: { own: true },
  participants: null, alerts: null, recurrenceRules: null, freeBusyStatus: 'busy', privacy: 'public',
} as unknown as CalendarEvent;

async function savedData(onSave: ReturnType<typeof vi.fn>): Promise<Partial<CalendarEvent>> {
  fireEvent.click(screen.getByText('form.save'));
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  return onSave.mock.calls[0][0];
}

describe('EventModal colour', () => {
  it('offers no colour and sends none for a new event', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<EventModal calendars={[own]} defaultDate={new Date('2026-11-20T10:00:00')} defaultCalendarId="own" onSave={onSave} onClose={vi.fn()} />);
    expect(screen.queryByText('form.color')).toBeNull();
    expect(screen.queryByRole('button', { name: '#ef4444' })).toBeNull();

    const data = await savedData(onSave);
    expect('color' in data).toBe(false);
  });

  it('leaves the colour an event has as it is, and a copy has it too', async () => {
    const red = { ...event, color: '#ef4444' } as CalendarEvent;
    const onSave = vi.fn().mockResolvedValue(undefined);
    const { unmount } = render(<EventModal event={red} startInEditMode calendars={[own]} onSave={onSave} onClose={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('form.title'), { target: { value: 'Dentist again' } });
    expect('color' in await savedData(onSave)).toBe(false);
    unmount();

    const onCopy = vi.fn().mockResolvedValue(undefined);
    render(<EventModal copyOf={red} calendars={[own]} onSave={onCopy} onClose={vi.fn()} />);
    expect((await savedData(onCopy)).color).toBe('#ef4444');
  });
});
