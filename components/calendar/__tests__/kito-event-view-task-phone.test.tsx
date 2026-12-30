import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { EventModal } from '../event-modal';
import { TaskModal } from '../task-modal';
import { useAuthStore } from '@/stores/auth-store';
import type { Calendar, CalendarEvent, CalendarTask } from '@/lib/jmap/types';

// kitomail (11.12.2026): the event view as a sheet (X, ⋮, pencil, no footer),
// Delete event as a red row in Edit event, and Edit task as a form sheet with Delete
// as a red row at the bottom.

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => 'en',
  useFormatter: () => ({ dateTime: (d: Date | string) => String(d), relativeTime: (d: Date | string) => String(d), number: (n: number) => String(n) }),
}));
vi.mock('../participant-availability', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../participant-availability')>()),
  ParticipantAvailability: () => null,
}));

const calendars = [
  { id: 'cal-1', name: 'Calendar', color: '#9B59EE', isDefault: true, myRights: { mayWriteAll: true, mayWriteOwn: true, mayUpdatePrivate: true, mayDelete: true } },
] as unknown as Calendar[];
const event = {
  id: 'evt-1', '@type': 'Event', uid: 'uid-1', calendarIds: { 'cal-1': true }, title: 'Testtermin 1', description: '',
  start: '2026-12-11T09:00:00', duration: 'PT1H', timeZone: 'Europe/Berlin', showWithoutTime: false,
  participants: null, recurrenceRules: null, virtualLocations: null, locations: null, alerts: null, useDefaultAlerts: false,
  freeBusyStatus: 'busy', privacy: 'public',
} as unknown as CalendarEvent;

afterEach(() => useAuthStore.setState({ client: null } as never));

describe('Event view on the phone', () => {
  it('is a sheet with ⋮ and the pencil, without the footer, and the pencil opens the form', async () => {
    const onMore = vi.fn();
    render(<EventModal isMobile event={event} calendars={calendars} onSave={vi.fn()} onClose={vi.fn()} onDelete={vi.fn()} onDuplicate={vi.fn()} onMore={onMore} />);
    expect(await screen.findByTestId('kito-event-view')).toBeTruthy();
    expect(screen.getByText('Testtermin 1')).toBeTruthy();
    expect(screen.queryByText('events.edit')).toBeNull();
    expect(screen.queryByLabelText('events.delete')).toBeNull();
    fireEvent.click(screen.getByTestId('kito-event-more'));
    expect(onMore).toHaveBeenCalled();
    expect(screen.getByTestId('kito-event-more').hasAttribute('data-kito-sheet-more')).toBe(true);
    // The calendar's name sits under the head, all details in one card.
    expect(document.querySelector('[data-kito-sheet-hint]')?.textContent).toBe('Calendar');
    expect(document.querySelectorAll('[data-kito-event-view] [data-kito-card]')).toHaveLength(1);
    fireEvent.click(screen.getByTestId('kito-event-edit'));
    expect(await screen.findByTestId('kito-event-form')).toBeTruthy();
    // One level down: ← back to the event, no X.
    expect(document.querySelector('[data-kito-sheet-back]')).not.toBeNull();
    expect(document.querySelector('[data-kito-sheet-cancel]')).toBeNull();
    fireEvent.click(document.querySelector('[data-kito-sheet-back]')!);
    expect(await screen.findByTestId('kito-event-view')).toBeTruthy();
  });

  it('keeps the X in a form opened straight into editing', async () => {
    render(<EventModal isMobile event={event} startInEditMode calendars={calendars} onSave={vi.fn()} onClose={vi.fn()} />);
    await screen.findByTestId('kito-event-form');
    expect(document.querySelector('[data-kito-sheet-cancel]')).not.toBeNull();
    expect(document.querySelector('[data-kito-sheet-back]')).toBeNull();
  });

  it('offers Delete event as a red row in Edit event', async () => {
    const onDelete = vi.fn();
    render(<EventModal isMobile event={event} startInEditMode calendars={calendars} onSave={vi.fn()} onClose={vi.fn()} onDelete={onDelete} />);
    const row = await screen.findByTestId('kito-event-delete');
    expect(row.getAttribute('data-kito-tone')).toBe('danger');
    fireEvent.click(row);
    expect(onDelete).toHaveBeenCalledWith('evt-1', undefined);
  });

  it('has no Delete row when creating an event', async () => {
    render(<EventModal isMobile calendars={calendars} defaultDate={new Date('2026-12-11T09:00:00')} defaultCalendarId="cal-1" onSave={vi.fn()} onClose={vi.fn()} onDelete={vi.fn()} />);
    await screen.findByTestId('kito-event-form');
    expect(screen.queryByTestId('kito-event-delete')).toBeNull();
  });
});

describe('Edit task on the phone', () => {
  const task = {
    id: 't1', '@type': 'Task', uid: 'u-t1', calendarIds: { 'cal-1': true }, title: 'Testtask 1', description: 'Hier ist eine Testaufgabe',
    due: '2026-12-11', showWithoutTime: true, priority: 0, progress: 'needs-action', alerts: null,
  } as unknown as CalendarTask;

  it('is a form sheet with the check mark, Delete as a red row and no footer', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn();
    render(<TaskModal isMobile task={task} calendars={calendars} onSave={onSave} onDelete={onDelete} onClose={vi.fn()} onAddSubtask={vi.fn()} />);
    expect(await screen.findByTestId('kito-task-form')).toBeTruthy();
    expect(screen.queryByText('tasks.cancel')).toBeNull();
    expect(document.activeElement?.getAttribute('placeholder')).not.toBe('tasks.title_placeholder');
    const values = [...document.querySelectorAll('[data-kito-row-value]')].map((v) => v.textContent);
    expect(values).toEqual(expect.arrayContaining(['tasks.priority_none', 'tasks.alert_none']));
    fireEvent.click(screen.getByTestId('kito-task-delete'));
    expect(onDelete).toHaveBeenCalledWith('t1');
    fireEvent.change(screen.getByPlaceholderText('tasks.title_placeholder'), { target: { value: 'Testtask 2' } });
    fireEvent.click(document.querySelector('[data-kito-sheet-save]')!);
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: 'Testtask 2', id: 't1' })));
  });

  it('opens a subtask from the action row', async () => {
    const onAddSubtask = vi.fn();
    render(<TaskModal isMobile task={task} calendars={calendars} onSave={vi.fn()} onClose={vi.fn()} onAddSubtask={onAddSubtask} />);
    fireEvent.click(await screen.findByTestId('task-add-subtask'));
    expect(onAddSubtask).toHaveBeenCalledWith(task);
  });
});

describe('More actions from the event sheet', () => {
  it('leaves out Edit event where the pencil edits, and keeps Duplicate and Delete', async () => {
    const { EventContextMenu } = await import('../event-context-menu');
    const menuRef = { current: null };
    render(
      <EventContextMenu
        event={event} position={{ x: 10, y: 10 }} isOpen onClose={vi.fn()} menuRef={menuRef}
        onEdit={vi.fn()} onDuplicate={vi.fn()} onExportICS={vi.fn()} onCopyTitle={vi.fn()} onDelete={vi.fn()}
        showEdit={false}
      />,
    );
    expect(screen.queryByText('events.edit')).toBeNull();
    expect(screen.getByText('events.duplicate')).toBeTruthy();
    expect(screen.getByText('events.delete').closest('[data-kito-danger]')).not.toBeNull();
  });
});
