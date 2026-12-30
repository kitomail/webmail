import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

// kitomail r5w (18.12.2026): on the phone the bell's list is a Mizu sheet - ✓✓ and the bin as
// round buttons in the head, the entries as rows in a card, an empty list as the empty state.

vi.mock('@/hooks/use-kito-phone', async (o) => ({ ...(await o<typeof import('@/hooks/use-kito-phone')>()), useKitoPhone: () => true }));
vi.mock('@/hooks/use-config', () => ({ useConfig: () => ({ appName: 'kitomail' }) }));
vi.mock('@/i18n/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const { NotificationSheet } = await import('../notification-center');
const { useNotificationCenterStore } = await import('@/stores/notification-center-store');

beforeEach(() => act(() => { useNotificationCenterStore.getState().clear(); }));
afterEach(() => cleanup());

const add = (level: 'error' | 'warning', title: string) => act(() => { useNotificationCenterStore.getState().add({ level, title, body: '' }); });

describe('Notifications on the phone', () => {
  it('is a sheet with the empty state when there is nothing', () => {
    render(<NotificationSheet onClose={() => {}} />);
    expect(document.querySelector('[data-kito-dialog-sheet]')).not.toBeNull();
    expect(document.querySelector('[data-kito-empty-state]')!.textContent).toContain('empty');
    expect((screen.getByRole('button', { name: 'mark_all_read' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'clear' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists the entries as rows, unread marked, each with its own dismiss', () => {
    add('error', 'Failed');
    add('warning', 'Careful');
    render(<NotificationSheet onClose={() => {}} />);
    const rows = document.querySelectorAll('[data-kito-note-row]');
    expect(rows).toHaveLength(2);
    expect(rows[0].hasAttribute('data-unread')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'mark_all_read' }));
    expect(document.querySelectorAll('[data-kito-note-row][data-unread]')).toHaveLength(0);
    fireEvent.click(screen.getAllByRole('button', { name: 'dismiss' })[0]);
    expect(document.querySelectorAll('[data-kito-note-row]')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'clear' }));
    expect(document.querySelector('[data-kito-empty-state]')).not.toBeNull();
  });
});
