import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSettings } from '../account-settings';
import { useEmailStore } from '@/stores/email-store';

vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => true,
}));
vi.mock('@/components/identity/identity-manager-modal', () => ({ IdentityManagerModal: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div data-testid="identity-modal" /> : null) }));
vi.mock('../signature-details-section', () => ({ SignatureDetailsSection: () => null }));
import { useAccountStore } from '@/stores/account-store';
import { useAuthStore } from '@/stores/auth-store';
import { useIdentityStore } from '@/stores/identity-store';
import type { Identity } from '@/lib/jmap/types';

// kitomail (Style Guide „Account“ + „Konto“, 09.12.2026, variant C): the phone shows one account card.

vi.mock('next-intl', () => {
  const t = (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key);
  return { useTranslations: () => t, useLocale: () => 'en' };
});
vi.mock('@/lib/stalwart/principal', () => ({ fetchPrincipalDisplayName: vi.fn(async () => 'Admin note (throwaway)') }));
vi.mock('../identity-settings', () => ({ EmailAddressesSection: () => null }));
vi.mock('../layout-settings', () => ({ MultipleAccountsSection: () => null }));
vi.mock('../sign-out-row', () => ({ SignOutRow: () => null }));
vi.mock('../account-archive-settings', () => ({ AccountArchiveSettings: () => null }));

const sam: Identity = {
  id: 'i1', name: 'Sam Settings', email: 'sam@x.test', textSignature: '', htmlSignature: '', mayDelete: false,
};

function entry(id: string, email: string, serverUrl = 'https://mail.x.test') {
  return {
    id, label: 'Admin note (throwaway)', displayName: 'Admin note (throwaway)', email, username: email, serverUrl,
    authMode: 'basic' as const, rememberMe: true, cookieSlot: 0, isConnected: true, hasError: false, lastLoginAt: 1,
    avatarColor: '#2563eb', isDefault: id === 'a',
  };
}

const updateIdentity = vi.fn();
const removeAccount = vi.fn();

function signIn(accounts: ReturnType<typeof entry>[]) {
  useAccountStore.setState({ accounts: accounts as never, activeAccountId: 'a', defaultAccountId: 'a' });
  useIdentityStore.setState({ identities: [sam] });
  useAuthStore.setState({
    username: 'sam@x.test', serverUrl: 'https://mail.x.test', isDemoMode: false, authMode: 'basic',
    client: { updateIdentity, getSharedAccounts: () => [] } as never,
    activeAccountId: 'a', identities: [sam], primaryIdentity: sam, removeAccount,
  } as never);
}

beforeEach(() => {
  updateIdentity.mockReset().mockResolvedValue(undefined);
  removeAccount.mockReset();
  useEmailStore.setState({ quota: { used: 120 * 1024 * 1024, total: 5 * 1024 * 1024 * 1024 } } as never);
});

describe('Account on the phone', () => {
  it('shows one card: head, your name, email address, storage and your addresses', () => {
    signIn([entry('a', 'sam@x.test')]);
    render(<AccountSettings />);
    const card = screen.getByTestId('kito-account-card');
    expect(card.querySelector('[data-kito-account-head]')?.textContent).toContain('Sam Settings');
    expect(card.querySelectorAll('[data-kito-account-email]').length).toBe(2);
    expect((screen.getByTestId('kito-account-name') as HTMLInputElement).value).toBe('Sam Settings');
    expect(screen.getByTestId('kito-account-storage')).toBeTruthy();
    expect(screen.getByTestId('kito-account-addresses')).toBeTruthy();
    expect(document.querySelector('[data-settings-section="profile"]')).toBeNull();
  });

  it('breaks the address only after the @', () => {
    signIn([entry('a', 'sam@x.test')]);
    render(<AccountSettings />);
    const parts = screen.getByTestId('kito-account-card').querySelector('[data-kito-account-email]')!.querySelectorAll('[data-kito-nobreak]');
    expect(Array.from(parts).map((p) => p.textContent)).toEqual(['sam@', 'x.test']);
  });

  it('opens your addresses', () => {
    signIn([entry('a', 'sam@x.test')]);
    render(<AccountSettings />);
    expect(screen.queryByTestId('identity-modal')).toBeNull();
    fireEvent.click(screen.getByTestId('kito-account-addresses'));
    expect(screen.getByTestId('identity-modal')).toBeTruthy();
  });

  it('saves the name typed in the row', async () => {
    signIn([entry('a', 'sam@x.test')]);
    render(<AccountSettings />);
    const input = screen.getByTestId('kito-account-name');
    fireEvent.change(input, { target: { value: 'Sam S.' } });
    await act(async () => { fireEvent.blur(input); });
    expect(updateIdentity).toHaveBeenCalled();
  });
});
