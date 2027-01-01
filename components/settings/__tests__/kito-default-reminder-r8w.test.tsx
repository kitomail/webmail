import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KitoDefaultReminder } from '@/components/kitomail/kito-default-reminder';
import { useAccountStore } from '@/stores/account-store';
import { useAuthStore } from '@/stores/auth-store';
import { useCalendarStore } from '@/stores/calendar-store';
import { useToastStore } from '@/stores/toast-store';
import type { Calendar, CalendarEventAlert } from '@/lib/jmap/types';

// kitomail r8w (29.12.2026, variant A): Settings > Calendar > Default reminder, for all calendars.

vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) => (values ? `${key}(${Object.values(values).join(',')})` : key);
  return { useTranslations: () => t, useLocale: () => 'en' };
});
let phone = true;
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone,
}));

const alert = (offset: string, action: 'display' | 'email' = 'display'): CalendarEventAlert =>
  ({ '@type': 'Alert', trigger: { '@type': 'OffsetTrigger', offset, relativeTo: 'start' }, action, acknowledged: null, relatedTo: null });
const cal = (id: string, extra: Partial<Calendar> = {}) => ({ id, name: id, isDefault: false, isShared: false, defaultAlertsWithTime: null, defaultAlertsWithoutTime: null, ...extra }) as Calendar;

type Update = Partial<Calendar>;
let updateCalendar: ReturnType<typeof vi.fn>;
const calls = () => updateCalendar.mock.calls.map((c) => [c[1], c[2]] as [string, Update]);
const offsets = (alerts: Calendar['defaultAlertsWithTime'] | undefined) => Object.values(alerts ?? {}).map((a) => (a.trigger as { offset: string }).offset);
const timed = () => screen.getByTestId('kito-reminder-timed') as HTMLSelectElement;
const allDay = () => screen.getByTestId('kito-reminder-allday') as HTMLSelectElement;
const shown = (select: HTMLElement) => select.closest('[data-kito-row]')!.querySelector('[data-kito-row-value]')!.textContent;

beforeEach(() => {
  phone = true;
  updateCalendar = vi.fn(async (_client: unknown, id: string, updates: Update) => {
    useCalendarStore.setState((s) => ({ calendars: s.calendars.map((c) => (c.id === id ? { ...c, ...updates } : c)) }));
  });
  useToastStore.setState({ toasts: [] });
  useAccountStore.setState({ activeAccountId: null } as never);
  useAuthStore.setState({ client: { getAccountId: () => 'acct' } } as never);
  useCalendarStore.setState({
    calendars: [cal('home', { isDefault: true }), cal('family'), cal('team', { isShared: true }), cal('feed')],
    icalSubscriptions: [{ id: 's1', calendarId: 'feed', name: 'Feed', url: 'https://example.org/f.ics', color: '#ff0000' }],
    updateCalendar,
  } as never);
});

describe('Default reminder', () => {
  it('writes one choice to every own calendar, the shown one last; not to shared ones and feeds', async () => {
    render(<KitoDefaultReminder phone />);
    expect(shown(timed())).toBe('alerts.none');
    fireEvent.change(timed(), { target: { value: '15-minutes' } });
    // At once on screen, before the server has answered.
    expect(shown(timed())).toBe('alerts.minutes_before(15)');
    await waitFor(() => expect(calls().map(([id]) => id)).toEqual(['family', 'home']));
    for (const [, update] of calls()) {
      expect(Object.keys(update)).toEqual(['defaultAlertsWithTime']);
      expect(offsets(update.defaultAlertsWithTime)).toEqual(['-PT15M']);
    }
    const ids = calls().flatMap(([, u]) => Object.keys(u.defaultAlertsWithTime ?? {}));
    expect(new Set(ids).size).toBe(2);
    expect(timed().value).toBe('15-minutes');
    expect(shown(allDay())).toBe('alerts.none');
  });

  it('all-day events: nine in the morning', async () => {
    render(<KitoDefaultReminder phone />);
    expect([...allDay().options].map((o) => o.textContent)).toEqual([
      'alerts.none', 'alerts.kito_at_nine(alerts.kito_on_day)', 'alerts.kito_at_nine(alerts.days_before(1))',
      'alerts.kito_at_nine(alerts.days_before(2))', 'alerts.kito_at_nine(alerts.weeks_before(1))', 'alerts.customize',
    ]);
    fireEvent.change(allDay(), { target: { value: '1-days-9' } });
    await waitFor(() => expect(calls()).toHaveLength(2));
    expect(offsets(calls()[0][1].defaultAlertsWithoutTime)).toEqual(['-PT15H']);
    expect(shown(allDay())).toBe('alerts.kito_at_nine(alerts.days_before(1))');
  });

  it('„Keine Erinnerung“ is an empty list; the server refuses null', async () => {
    useCalendarStore.setState({ calendars: [cal('home', { isDefault: true, defaultAlertsWithTime: { a: alert('-PT15M') } })] } as never);
    render(<KitoDefaultReminder phone />);
    fireEvent.change(timed(), { target: { value: 'none' } });
    await waitFor(() => expect(calls()).toEqual([['home', { defaultAlertsWithTime: {} }]]));
  });

  it('two quick choices end with the last one everywhere', async () => {
    render(<KitoDefaultReminder phone />);
    fireEvent.change(timed(), { target: { value: '15-minutes' } });
    fireEvent.change(timed(), { target: { value: '1-hours' } });
    expect(shown(timed())).toBe('alerts.hours_before(1)');
    await waitFor(() => expect(calls()).toHaveLength(4));
    await waitFor(() => expect(useCalendarStore.getState().calendars.filter((c) => ['home', 'family'].includes(c.id)).map((c) => offsets(c.defaultAlertsWithTime))).toEqual([['-PT1H'], ['-PT1H']]));
    expect(shown(timed())).toBe('alerts.hours_before(1)');
  });

  it('says so when a calendar refuses, and shows the old choice again', async () => {
    updateCalendar.mockRejectedValueOnce(new Error('no'));
    render(<KitoDefaultReminder phone />);
    fireEvent.change(timed(), { target: { value: '15-minutes' } });
    await waitFor(() => expect(useToastStore.getState().toasts).toHaveLength(1));
    await waitFor(() => expect(shown(timed())).toBe('alerts.none'));
    expect(calls().map(([id]) => id)).toEqual(['family']);
  });

  it('„Anpassen“: several reminders or e-mail, saved for all with the check mark', async () => {
    render(<KitoDefaultReminder phone />);
    fireEvent.change(timed(), { target: { value: 'custom' } });
    const form = await screen.findByTestId('kito-default-reminder-form');
    const add = () => within(form).getAllByTestId('kito-event-add-reminder');
    fireEvent.click(add()[0]);
    fireEvent.click(add()[0]);
    fireEvent.change(within(form).getAllByTestId('kito-alert-action')[1], { target: { value: 'email' } });
    fireEvent.click(add()[1]);
    expect(updateCalendar).not.toHaveBeenCalled();
    fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);
    await waitFor(() => expect(calls()).toHaveLength(2));
    const [, update] = calls()[1];
    expect(Object.values(update.defaultAlertsWithTime!).map((a) => a.action)).toEqual(['display', 'email']);
    expect(offsets(update.defaultAlertsWithoutTime)).toEqual(['-PT15H']);
    expect(shown(timed())).toBe('alerts.minutes_before(10), alerts.by_email(alerts.minutes_before(10))');
    // An unusual one stands first in the menu, so „Anpassen“ can be picked again.
    expect(timed().value).toBe('current');
  });

  it('on the desktop: two settings of the usual kind', () => {
    phone = false;
    render(<KitoDefaultReminder phone={false} />);
    expect(screen.getAllByText('settings.default_reminder')).toHaveLength(2);
    expect(screen.getAllByRole('combobox')).toHaveLength(2);
    expect(document.querySelector('[data-kito-row]')).toBeNull();
  });

  it('is not there without a calendar', () => {
    useCalendarStore.setState({ calendars: [] } as never);
    const { container } = render(<KitoDefaultReminder phone />);
    expect(container.innerHTML).toBe('');
  });
});
