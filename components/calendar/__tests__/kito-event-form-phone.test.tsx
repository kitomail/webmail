import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { EventModal } from '../event-modal';
import { useAuthStore } from '@/stores/auth-store';
import type { Calendar, CalendarEvent } from '@/lib/jmap/types';

// kitomail (11.12.2026): Create event on the phone as a form sheet after the
// Style Guide: X and check mark in the head, no Cancel/Save bar, the calendar as a sub-page,
// Add file with Files for accounts that have them (kito plus, kito max).

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'en',
  useFormatter: () => ({
    dateTime: (d: Date | string) => String(d),
    relativeTime: (d: Date | string) => String(d),
    number: (n: number) => String(n),
  }),
}));
vi.mock('../participant-availability', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../participant-availability')>()),
  ParticipantAvailability: () => null,
}));
vi.mock('@/components/files/file-picker-dialog', () => ({
  FilePickerDialog: ({ onPick, overSheet }: { onPick: (nodes: unknown[]) => void; overSheet?: boolean }) => (
    <button
      type="button"
      data-testid="fake-files-picker"
      data-over-sheet={overSheet ? '' : undefined}
      onClick={() => onPick([{ id: 'n1', name: 'plan.pdf', size: 8, type: 'application/pdf', blobId: 'fb1' }])}
    >
      pick
    </button>
  ),
}));

const calendars = [
  { id: 'cal-1', name: 'Work', color: '#123456', isDefault: true, myRights: { mayWriteAll: true, mayWriteOwn: true, mayUpdatePrivate: true } },
] as unknown as Calendar[];

const event = {
  id: 'evt-1', '@type': 'Event', uid: 'uid-1', calendarIds: { 'cal-1': true }, title: 'Site visit', description: '',
  start: '2026-11-20T10:00:00', duration: 'PT1H', timeZone: 'Europe/Berlin', showWithoutTime: false,
  participants: null, recurrenceRules: null, virtualLocations: null, locations: null, alerts: null, useDefaultAlerts: false,
  freeBusyStatus: 'busy', privacy: 'public',
} as unknown as CalendarEvent;

function useClient(files: boolean) {
  const client = {
    getCalendarsAccountId: () => 'account-1',
    getFilesAccountId: () => 'files-acc',
    supportsCalendarBlobLinks: () => true,
    supportsFiles: () => files,
    getMaxSizeUpload: () => 1000,
    fetchBlob: vi.fn(async () => new Blob(['%PDF-1.7'], { type: 'application/pdf' })),
    uploadBlob: vi.fn(async (file: File, _opts?: unknown) => ({ blobId: "blob-new", size: file.size, type: file.type })),
    hasAccountCapability: () => false,
    getAccountOwners: async () => ({}),
  };
  useAuthStore.setState({ client } as never);
  return client;
}

function renderForm(onSave = vi.fn().mockResolvedValue(undefined)) {
  render(<EventModal isMobile event={event} startInEditMode calendars={calendars} onSave={onSave} onClose={vi.fn()} />);
  return onSave;
}

async function save(onSave: ReturnType<typeof vi.fn>): Promise<Partial<CalendarEvent>> {
  fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  return onSave.mock.calls[0][0];
}

afterEach(() => useAuthStore.setState({ client: null } as never));

describe('Create event on the phone (Style Guide, Formular-Blatt)', () => {
  it('is a sheet with X and check mark, without the Cancel/Save bar', async () => {
    useClient(false);
    const onSave = renderForm();
    expect(await screen.findByTestId('kito-event-form')).toBeTruthy();
    expect(document.querySelector('[data-kito-sheet-save]')).not.toBeNull();
    expect(screen.queryByText('form.cancel')).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('form.title'), { target: { value: 'Site visit 2' } });
    const data = await save(onSave);
    expect(data.title).toBe('Site visit 2');
  });

  it('shows the choices as rows with their value, and Reminder as one of them; „Anpassen“ shows its own rows (r8w)', async () => {
    useClient(false);
    render(<EventModal isMobile calendars={calendars} defaultDate={new Date('2026-11-20T10:00:00')} defaultCalendarId="cal-1" onSave={vi.fn()} onClose={vi.fn()} />);
    await screen.findByTestId('kito-event-form');
    const values = [...document.querySelectorAll('[data-kito-row-value]')].map((v) => v.textContent);
    expect(values).toEqual(expect.arrayContaining(['recurrence.none', 'form.show_as_busy', 'form.visibility_private', 'form.status_confirmed']));
    expect(screen.getByText('form.visibility_hint_private')).toBeTruthy();
    expect(screen.queryByTestId('kito-event-add-reminder')).toBeNull();
    fireEvent.change(screen.getByTestId('kito-event-reminder'), { target: { value: 'custom' } });
    fireEvent.click(screen.getByTestId('kito-event-add-reminder'));
    expect(screen.getByText('alerts.use_defaults')).toBeTruthy();
    // Own reminders: one row each, "None" first among the units takes it away.
    const unit = screen.getByTestId('kito-alert-unit') as HTMLSelectElement;
    expect(unit.options[0].value).toBe('none');
    expect(unit.options[0].textContent).toBe('tasks.alert_none');
    expect(screen.getByTestId('kito-alert-action')).toBeTruthy();
    fireEvent.change(unit, { target: { value: 'none' } });
    expect(screen.queryByTestId('kito-alert-row')).toBeNull();
    expect(screen.getByText('alerts.none')).toBeTruthy();
  });

  it('has no row for the calendar with one calendar, and none for a colour (r8k)', async () => {
    useClient(false);
    renderForm();
    expect(await screen.findByTestId('kito-event-form')).toBeTruthy();
    expect(screen.queryByTestId('kito-event-calendar')).toBeNull();
    expect(screen.queryByText('form.color')).toBeNull();
  });

  it('shows the calendar\'s colour beside its name and picks one on a page with all colours (r8k)', async () => {
    useClient(false);
    const family = { ...calendars[0], id: 'cal-2', name: 'Family', color: '#ff00aa', isDefault: false } as Calendar;
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(<EventModal isMobile calendars={[...calendars, family]} defaultDate={new Date('2026-11-20T10:00:00')} defaultCalendarId="cal-1" onSave={onSave} onClose={vi.fn()} />);
    const row = await screen.findByTestId('kito-event-calendar');
    const dot = (el: Element) => el.querySelector<HTMLElement>('[data-kito-cal-swatch]')!.style.backgroundColor;
    expect(row.textContent).toContain('Work');
    expect(dot(row)).toBe('rgb(18, 52, 86)');
    fireEvent.click(row);
    const page = await screen.findByTestId('kito-event-calendar-page');
    const choices = [...page.querySelectorAll('[data-kito-card] button')];
    expect(choices.map((el) => [el.textContent, el.getAttribute('aria-pressed'), dot(el)])).toEqual([
      ['Work', 'true', 'rgb(18, 52, 86)'],
      ['Family', 'false', 'rgb(255, 0, 170)'],
    ]);
    fireEvent.click(choices[1]);
    expect(dot(await screen.findByTestId('kito-event-calendar'))).toBe('rgb(255, 0, 170)');
    const data = await save(onSave);
    expect(data.calendarIds).toEqual({ 'cal-2': true });
    expect(data.privacy).toBe('private');
    expect('color' in data).toBe(false);
  });

  it('opens the device picker straight away for an account without Files (kito)', async () => {
    useClient(false);
    renderForm();
    await screen.findByTestId('kito-event-form');
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = vi.spyOn(input, 'click').mockImplementation(() => {});
    fireEvent.click(screen.getByTestId('kito-event-add-file'));
    expect(click).toHaveBeenCalled();
    // r5k: no Files row without Files, and no menu at all
    expect(screen.queryByTestId('kito-event-attach-files')).toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('offers both ways as rows of the card (r5k, 17.12.2026, variant C): Add file opens the device picker straight away', async () => {
    useClient(true);
    renderForm();
    await screen.findByTestId('kito-event-form');
    const card = screen.getByTestId('kito-event-attachments');
    const add = screen.getByTestId('kito-event-add-file');
    const files = screen.getByTestId('kito-event-attach-files');
    expect(card.contains(add) && card.contains(files)).toBe(true);
    expect(add.hasAttribute('data-kito-row') && files.hasAttribute('data-kito-row')).toBe(true);
    expect(add.getAttribute('data-kito-tone')).toBe('action');
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = vi.spyOn(input, 'click').mockImplementation(() => {});
    fireEvent.click(add);
    expect(click).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('offers Files for an account with Files and attaches a copy of the file on save', async () => {
    const client = useClient(true);
    const onSave = renderForm();
    await screen.findByTestId('kito-event-form');
    fireEvent.click(screen.getByTestId('kito-event-attach-files'));
    const picker = await screen.findByTestId('fake-files-picker');
    fireEvent.click(picker);
    expect(screen.getByText('plan.pdf')).toBeTruthy();

    const data = await save(onSave);
    expect(client.fetchBlob).toHaveBeenCalledWith('fb1', 'plan.pdf', 'application/pdf', 'files-acc');
    const uploaded = client.uploadBlob.mock.calls[0][0] as File;
    expect(uploaded.name).toBe('plan.pdf');
    expect(client.uploadBlob.mock.calls[0][1]).toEqual({ accountId: 'account-1', noHold: true });
    const links = Object.values(data.links ?? {});
    expect(links).toEqual([
      { '@type': 'Link', blobId: 'blob-new', rel: 'enclosure', contentType: 'application/pdf', size: 8, title: 'plan.pdf' },
    ]);
  });
});
