import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Mailbox } from '@/lib/jmap/types';

// kitomail (r6h, 19.12.2026): the profile sheet on the phone - the storage in use as a bar,
// where the menu starts for kitomail.css, and every own account in the Style Guide lilac.

const { AccountSwitcher, kitoStoragePercent } = await import('../account-switcher');
const { useAccountStore } = await import('@/stores/account-store');
const { useAuthStore } = await import('@/stores/auth-store');
const { useEmailStore } = await import('@/stores/email-store');
const { useSettingsStore } = await import('@/stores/settings-store');

const inbox = [{ id: 'inbox', name: 'Inbox', role: 'inbox', totalEmails: 1, unreadEmails: 0 }] as unknown as Mailbox[];

function account(id: string, avatarColor: string) {
  return {
    id, label: `${id}@example.org`, email: `${id}@example.org`, username: `${id}@example.org`, displayName: id,
    serverUrl: 'https://mail.example.org', avatarColor, cookieSlot: 0, isConnected: true, isDefault: id === 'a',
  };
}

const open = () => fireEvent.click(screen.getByTestId('account-switcher'));

describe('kitomail: profile sheet (r6h)', () => {
  beforeEach(() => {
    useAccountStore.setState({ accounts: [account('a', '#336699'), account('b', '#993366'), account('c', '#669933')] } as never);
    useAuthStore.setState({ activeAccountId: 'a' } as never);
    useEmailStore.setState({ mailboxes: inbox, accountMailboxes: {}, quota: { used: 270, total: 1000 } } as never);
    useSettingsStore.setState({ interfaceLayout: 'mountain-view' } as never);
  });

  it('draws the storage in use as a bar filled to the share, next to the text', () => {
    render(<AccountSwitcher variant="header" />);
    open();
    const storage = document.querySelector('[data-mv-storage]')!;
    const fill = storage.querySelector('[data-kito-storage-bar] > span') as HTMLElement;
    expect(fill.style.width).toBe('27%');
    expect(storage.querySelector('[data-kito-storage-bar]')!.getAttribute('aria-hidden')).toBe('true');
  });

  // r7e (22.12.2026): asked for anew at each opening, not only once per session.
  it('asks for the storage each time the menu opens', () => {
    const fetchQuota = vi.fn(async () => {});
    const client = {};
    useEmailStore.setState({ fetchQuota } as never);
    useAuthStore.setState({ client } as never);
    render(<AccountSwitcher variant="header" />);
    expect(fetchQuota).not.toHaveBeenCalled();
    open(); open(); open();
    expect(fetchQuota).toHaveBeenCalledTimes(2);
    expect(fetchQuota).toHaveBeenLastCalledWith(client);
    useAuthStore.setState({ client: null } as never);
  });

  it('tells kitomail.css where the menu starts', () => {
    render(<AccountSwitcher variant="header" />);
    open();
    const pop = document.querySelector('[data-mv-account-popover]') as HTMLElement;
    expect(pop.style.getPropertyValue('--kito-popover-top')).toMatch(/^\d+px$/);
  });

  it('draws every own account in the Style Guide lilac', () => {
    render(<AccountSwitcher variant="header" />);
    open();
    for (const row of screen.getAllByTestId('account-option')) {
      const avatar = row.querySelector('.rounded-full') as HTMLElement;
      expect(avatar.style.backgroundColor).toBe('rgb(227, 221, 243)');
      expect(avatar.style.color).toBe('rgb(83, 68, 116)');
    }
  });

  it('keeps the share between 0 and 100', () => {
    expect(kitoStoragePercent(0, 0)).toBe(0);
    expect(kitoStoragePercent(5, 1000)).toBe(1);
    expect(kitoStoragePercent(2000, 1000)).toBe(100);
  });
});
