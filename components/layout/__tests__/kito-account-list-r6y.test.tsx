import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import type { Mailbox } from '@/lib/jmap/types';

// kitomail (r6y, 21.12.2026): the list of the other accounts in the account menu is the
// one lib/kito-account-list-fit.ts holds to whole rows; kitomail.css finds it by its mark.

const { AccountSwitcher } = await import('../account-switcher');
const { useAccountStore } = await import('@/stores/account-store');
const { useAuthStore } = await import('@/stores/auth-store');
const { useEmailStore } = await import('@/stores/email-store');
const { useSettingsStore } = await import('@/stores/settings-store');

const inbox = [{ id: 'inbox', name: 'Inbox', role: 'inbox', totalEmails: 1, unreadEmails: 0 }] as unknown as Mailbox[];

function account(id: string) {
  return {
    id, label: `${id}@example.org`, email: `${id}@example.org`, username: `${id}@example.org`, displayName: id,
    serverUrl: 'https://mail.example.org', avatarColor: '#336699', cookieSlot: 0, isConnected: true, isDefault: id === 'a',
  };
}

describe('kitomail: account list of whole rows (r6y)', () => {
  beforeEach(() => {
    useAccountStore.setState({ accounts: ['a', 'b', 'c', 'd', 'e', 'f'].map(account) } as never);
    useAuthStore.setState({ activeAccountId: 'a' } as never);
    useEmailStore.setState({ mailboxes: inbox, accountMailboxes: {}, quota: { used: 270, total: 1000 } } as never);
  });

  it('marks the list of the other accounts in the account menu', () => {
    useSettingsStore.setState({ interfaceLayout: 'mountain-view' } as never);
    render(<AccountSwitcher variant="header" />);
    fireEvent.click(screen.getByTestId('account-switcher'));
    const list = document.querySelector('[data-kito-account-list]') as HTMLElement;
    expect(list).not.toBeNull();
    expect(list.querySelectorAll('[data-testid="account-option"]')).toHaveLength(5);
  });

  it('leaves the other layouts alone', () => {
    useSettingsStore.setState({ interfaceLayout: 'default' } as never);
    render(<AccountSwitcher variant="header" />);
    fireEvent.click(screen.getByTestId('account-switcher'));
    expect(document.querySelector('[data-kito-account-list]')).toBeNull();
  });
});
