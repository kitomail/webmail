import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EventModal } from '../event-modal';
import type { Calendar, CalendarEvent, CalendarEventAlert } from '@/lib/jmap/types';

// kitomail r8w (29.12.2026): the reminder of an event on the phone is one row with a menu.

let phone = true;
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone,
}));
vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) => (values ? `${key}(${Object.values(values).join(',')})` : key);
  return {
    useTranslations: () => t,
    useLocale: () => 'en',
    useFormatter: () => ({ dateTime: (d: Date | string) => String(d), relativeTime: (d: Date | string) => String(d), number: (n: number) => String(n) }),
  };
});
vi.mock('../participant-availability', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../participant-availability')>()),
  ParticipantAvailability: () => null,
}));

const alert = (offset: string, action: 'display' | 'email' = 'display'): CalendarEventAlert =>
  ({ '@type': 'Alert', trigger: { '@type': 'OffsetTrigger', offset, relativeTo: 'start' }, action, acknowledged: null, relatedTo: null });
const calendars = [{
  id: 'cal-1', name: 'Work', color: '#123456', isDefault: true, myRights: { mayWriteAll: true, mayWriteOwn: true, mayUpdatePrivate: true },
  defaultAlertsWithTime: { t: alert('-PT15M') }, defaultAlertsWithoutTime: { d: alert('-PT15H') },
}] as unknown as Calendar[];
const event = (extra: Partial<CalendarEvent>) => ({
  id: 'evt-1', '@type': 'Event', uid: 'uid-1', calendarIds: { 'cal-1': true }, title: 'Site visit', description: '',
  start: '2026-11-20T10:00:00', duration: 'PT1H', timeZone: 'Europe/Berlin', showWithoutTime: false, participants: null, recurrenceRules: null,
  virtualLocations: null, locations: null, alerts: null, useDefaultAlerts: false, freeBusyStatus: 'busy', privacy: 'private', ...extra,
}) as unknown as CalendarEvent;

beforeEach(() => { phone = true; });
const row = () => screen.getByTestId('kito-event-reminder') as HTMLSelectElement;
const shown = () => row().closest('[data-kito-row]')!.querySelector('[data-kito-row-value]')!.textContent;
const pick = (value: string) => fireEvent.change(row(), { target: { value } });
async function open(existing?: CalendarEvent, extra: Record<string, unknown> = {}) {
  const onSave = vi.fn();
  render(<EventModal isMobile event={existing} startInEditMode={!!existing} calendars={calendars} defaultDate={new Date('2026-11-20T10:00:00')} defaultCalendarId="cal-1" onSave={onSave} onClose={vi.fn()} {...extra} />);
  await screen.findByTestId('kito-event-form');
  return async (): Promise<Partial<CalendarEvent>> => {
    fireEvent.change(screen.getByPlaceholderText('form.title'), { target: { value: 'Neu' } });
    fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    return onSave.mock.calls[0][0];
  };
}
const offsets = (alerts: CalendarEvent['alerts'] | undefined) => Object.values(alerts ?? {}).map((a) => (a.trigger as { offset: string }).offset);

describe('Reminder in the event form on the phone', () => {
  it('a new event starts with the default reminder', async () => {
    const save = await open();
    expect(row().value).toBe('default');
    expect(shown()).toBe('alerts.minutes_before(15)');
    expect(row().options[0].textContent).toBe('settings.default_reminder (alerts.minutes_before(15))');
    expect([...row().options].map((o) => o.value)).not.toContain('current');
    expect((await save()).useDefaultAlerts).toBe(true);
  });

  it('another time, or none, for this event only', async () => {
    const save = await open();
    pick('30-minutes');
    expect(shown()).toBe('alerts.minutes_before(30)');
    const data = await save();
    expect(data.useDefaultAlerts).toBe(false);
    expect(offsets(data.alerts)).toEqual(['-PT30M']);
  });

  it('no reminder, and back to the default', async () => {
    const save = await open();
    pick('none');
    expect(shown()).toBe('alerts.none');
    pick('default');
    expect(shown()).toBe('alerts.minutes_before(15)');
    pick('none');
    const data = await save();
    expect(data.useDefaultAlerts).toBe(false);
    expect(data.alerts).toBeUndefined();
  });

  it('all day: the all-day default, and times at nine', async () => {
    const save = await open(undefined, { defaultAllDay: true });
    expect(shown()).toBe('alerts.kito_at_nine(alerts.days_before(1))');
    pick('2-days-9');
    const data = await save();
    expect(data.showWithoutTime).toBe(true);
    expect(offsets(data.alerts)).toEqual(['-P1DT15H']);
  });

  it('a reminder picked for a time becomes nine on the day once the event is all day, and comes back', async () => {
    const save = await open();
    pick('30-minutes');
    const toggle = document.querySelector<HTMLElement>('[data-testid="kito-event-form"] [role="switch"]')!;
    fireEvent.click(toggle);
    expect(shown()).toBe('alerts.kito_at_nine(alerts.kito_on_day)');
    fireEvent.click(toggle);
    expect(shown()).toBe('alerts.minutes_before(30)');
    fireEvent.click(toggle);
    expect(offsets((await save()).alerts)).toEqual(['PT9H']);
  });

  it('„Anpassen“ starts with the default as a row of its own, and „use defaults“ leads back', async () => {
    await open();
    pick('custom');
    expect(screen.getAllByTestId('kito-alert-row')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('kito-event-add-reminder'));
    expect(screen.getAllByTestId('kito-alert-row')).toHaveLength(2);
    fireEvent.click(screen.getByTestId('kito-event-use-defaults'));
    expect(row().value).toBe('default');
  });

  it('an event with several reminders or one by e-mail shows them all', async () => {
    await open(event({ alerts: { a: alert('-PT15M'), b: alert('-P1D') } }));
    expect(screen.queryByTestId('kito-event-reminder')).toBeNull();
    expect(screen.getAllByTestId('kito-alert-row')).toHaveLength(2);
  });

  it('an event made with an earlier default keeps it, and can take today\'s', async () => {
    const save = await open(event({ useDefaultAlerts: true, alerts: { t: alert('-PT45M') } }));
    expect(shown()).toBe('alerts.minutes_before(45)');
    expect(row().value).toBe('current');
    pick('default');
    expect(shown()).toBe('alerts.minutes_before(15)');
    const data = await save();
    expect(offsets(data.alerts)).toEqual(['-PT15M']);
  });

  it('leaves an all-day event\'s reminder at midnight alone until another is picked', async () => {
    const save = await open(event({ showWithoutTime: true, start: '2026-11-20T00:00:00', duration: 'P1D', timeZone: null, alerts: { a: alert('-P1D') } }));
    expect(shown()).toBe('alerts.days_before(1)');
    const data = await save();
    expect('alerts' in data).toBe(false);
  });

  it('on the desktop the form is Bulwark\'s, with nine o\'clock for all-day events', async () => {
    phone = false;
    render(<EventModal calendars={calendars} defaultAllDay defaultDate={new Date('2026-11-20T10:00:00')} defaultCalendarId="cal-1" onSave={vi.fn()} onClose={vi.fn()} />);
    expect(await screen.findByText('alerts.kito_at_nine(alerts.days_before(1))')).toBeTruthy();
    fireEvent.click(screen.getByText('alerts.customize'));
    const unit = screen.getByLabelText('alerts.unit') as HTMLSelectElement;
    expect(unit.value).toBe('days-9');
    expect(screen.queryByTestId('kito-event-reminder')).toBeNull();
  });
});
