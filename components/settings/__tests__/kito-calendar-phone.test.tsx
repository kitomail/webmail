import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import type { Calendar } from '@/lib/jmap/types';

// kitomail (Style Guide „Kalender“, Patch r2p, 10.12.2026).

vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) => (values ? `${key} ${Object.values(values).join(' ')}` : key);
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('../mail-apps-setup', () => ({ MailAppsSetup: () => <div data-testid="mail-apps-setup" /> }));

const { CalendarSettings } = await import('../calendar-settings');
const { KitoCalendarManagement } = await import('../kito-calendar-management');

const cal = (id: string, name: string, extra: Partial<Calendar> = {}) => ({ id, name, color: '#9B59EE', ...extra }) as Calendar;

function management(overrides: Partial<React.ComponentProps<typeof KitoCalendarManagement>> = {}) {
  const props: React.ComponentProps<typeof KitoCalendarManagement> = {
    calendars: [cal('c1', 'Mein Kalender', { isDefault: true }), cal('c2', 'Arbeit')],
    colorOf: (c) => c.color ?? '#9B59EE',
    nameOf: (c) => c.name,
    subscriptions: [],
    mayCreate: true,
    canImport: true,
    canSubscribe: true,
    isLoading: false,
    onRename: vi.fn(async () => true),
    onColor: vi.fn(),
    onDefaultAlerts: vi.fn(async () => true),
    onCreate: vi.fn(async () => true),
    onDelete: vi.fn(),
    onClear: vi.fn(),
    onImport: vi.fn(),
    onSubscribe: vi.fn(),
    onRefreshSubscription: vi.fn(),
    onEditSubscription: vi.fn(),
    onUnsubscribe: vi.fn(),
    ...overrides,
  };
  render(<KitoCalendarManagement {...props} />);
  return props;
}

describe('Calendar settings on the phone', () => {
  it('keeps the default view, event length, week numbers and the visible hours; nothing else', () => {
    render(<CalendarSettings />);
    const page = screen.getByTestId('kito-calendar-settings');
    for (const id of ['kito-cal-view', 'kito-cal-length', 'kito-cal-week-numbers', 'kito-cal-hours-from', 'kito-cal-hours-until']) {
      expect(within(page).getByTestId(id)).toBeTruthy();
    }
    for (const gone of ['invitation_parsing', 'tinted_events', 'calendar_free_scroll', 'hover_preview', 'show_birthday_calendar', 'enable_tasks', 'limit_hours', 'hide_non_working_days']) {
      expect(within(page).queryByText(gone)).toBeNull();
    }
    expect(document.querySelector('[data-settings-section]')).toBeNull();
  });

  it('lists the calendars with „Standard“ under the default one and the three actions', () => {
    management();
    const list = screen.getByTestId('kito-calendars');
    expect(within(list).getByTestId('kito-calendar-c1').textContent).toContain('default');
    expect(within(list).getByTestId('kito-calendar-c2').textContent).not.toContain('default');
    for (const id of ['kito-calendar-new', 'kito-calendar-import', 'kito-calendar-subscribe', 'kito-calendar-other-apps']) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
    expect(screen.queryByText('share_open')).toBeNull();
  });

  it('a calendar opens with name, colour and reminders; the default one has no Delete', () => {
    management();
    fireEvent.click(screen.getByTestId('kito-calendar-c1'));
    const form = screen.getByTestId('kito-calendar-form');
    expect((within(form).getByTestId('kito-calendar-name') as HTMLInputElement).value).toBe('Mein Kalender');
    expect(within(form).getByTestId('kito-calendar-color')).toBeTruthy();
    expect(within(form).getByTestId('kito-calendar-alerts')).toBeTruthy();
    expect(within(form).getByTestId('kito-calendar-clear')).toBeTruthy();
    expect(within(form).queryByTestId('kito-calendar-delete')).toBeNull();
  });

  it('Delete asks in an action sheet, then deletes', async () => {
    const props = management();
    fireEvent.click(screen.getByTestId('kito-calendar-c2'));
    fireEvent.click(screen.getByTestId('kito-calendar-delete'));
    const sheet = screen.getByTestId('kito-calendar-delete-sheet');
    fireEvent.click(within(sheet).getByText('delete'));
    await waitFor(() => expect(props.onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'c2' })));
  });

  it('New calendar creates with the name typed and kitomail\'s colour (11.12.2026: name and colour)', async () => {
    const props = management();
    fireEvent.click(screen.getByTestId('kito-calendar-new'));
    fireEvent.change(screen.getByTestId('kito-new-calendar-name'), { target: { value: 'Sport' } });
    fireEvent.keyDown(screen.getByTestId('kito-new-calendar-name'), { key: 'Enter' });
    expect(props.onCreate).toHaveBeenCalledWith('Sport', '#9B59EE');
  });

  it('New calendar takes a colour from its colour page', async () => {
    const props = management();
    fireEvent.click(screen.getByTestId('kito-calendar-new'));
    fireEvent.click(screen.getByTestId('kito-new-calendar-color'));
    const page = await screen.findByTestId('kito-new-calendar-color-page');
    fireEvent.click(page.querySelector('button')!);
    fireEvent.change(await screen.findByTestId('kito-new-calendar-name'), { target: { value: 'Sport' } });
    fireEvent.keyDown(screen.getByTestId('kito-new-calendar-name'), { key: 'Enter' });
    expect(props.onCreate).toHaveBeenCalledWith('Sport', '#3b82f6');
  });

  it('„In anderen Apps nutzen“ opens the Zugangsdaten page', () => {
    management();
    fireEvent.click(screen.getByTestId('kito-calendar-other-apps'));
    expect(screen.getByTestId('mail-apps-setup')).toBeTruthy();
  });
});
