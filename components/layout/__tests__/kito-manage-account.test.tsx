import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import type { Mailbox } from '@/lib/jmap/types';

// kitomail (10.12.2026): „Konto verwalten“ in the profile sheet opens Settings › Account.

const push = vi.hoisted(() => vi.fn());
vi.mock('@/i18n/navigation', () => ({
  useRouter: () => ({ push, back: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/en',
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

const { AccountSwitcher } = await import('../account-switcher');
const { useAccountStore } = await import('@/stores/account-store');
const { useAuthStore } = await import('@/stores/auth-store');
const { useEmailStore } = await import('@/stores/email-store');
const { useSettingsStore } = await import('@/stores/settings-store');

const inbox = [{ id: 'inbox', name: 'Inbox', role: 'inbox', totalEmails: 1, unreadEmails: 0 }] as unknown as Mailbox[];

describe('Konto verwalten', () => {
  it('opens /settings/account', () => {
    useAccountStore.setState({ accounts: [{ id: 'a', label: 'a@example.com', email: 'a@example.com', username: 'a@example.com', displayName: 'A', serverUrl: 'https://mail.example.com', avatarColor: '#336699', cookieSlot: 0, isConnected: true, isDefault: true }] } as never);
    useAuthStore.setState({ activeAccountId: 'a' } as never);
    useEmailStore.setState({ mailboxes: inbox } as never);
    useSettingsStore.setState({ interfaceLayout: 'mountain-view' } as never);
    render(<AccountSwitcher variant="header" />);
    fireEvent.click(screen.getByTestId('account-switcher'));
    fireEvent.click(document.querySelector('[data-mv-manage-account]') as HTMLElement);
    expect(push).toHaveBeenCalledWith('/settings/account');
  });
});
