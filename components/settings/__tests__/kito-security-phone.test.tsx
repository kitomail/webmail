import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// kitomail (Style Guide, Einstellungen › Password & sign-in, phone): cards with rows;
// Change password is a form sheet, 2FA, Connection details, App passwords and Masked
// addresses are sub-pages (back, title, X). No API keys and no Encryption, on any device.

const phone = vi.hoisted(() => ({ on: true }));
vi.mock('@/hooks/use-kito-phone', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/use-kito-phone')>()),
  useKitoPhone: () => phone.on,
}));
vi.mock('@/components/settings/masked-addresses-section', () => ({ MaskedAddressesSection: () => <div data-testid="masked-section" /> }));
vi.mock('@/lib/mail-client-config', () => ({
  fetchMailClientConfig: vi.fn().mockResolvedValue({
    username: 'ann@example.com',
    imap: { hostname: 'imap.example.com', port: 993, security: 'ssl' },
    smtp: { hostname: 'smtp.example.com', port: 465, security: 'ssl' },
    caldav: 'https://dav.example.com/cal/ann',
  }),
}));

const { AccountSecuritySettings } = await import('@/components/settings/account-security-settings');
const { useAccountSecurityStore } = await import('@/stores/account-security-store');
const { useAuthStore } = await import('@/stores/auth-store');

beforeEach(() => {
  phone.on = true;
  useAuthStore.setState({
    isAuthenticated: false, authMode: 'basic',
    client: { getUsername: () => 'ann@example.com', getServerUrl: () => 'https://mail.example.com' },
  } as never);
  useAccountSecurityStore.setState({
    isStalwart: true, isProbing: false, otpEnabled: false, isSaving: false,
    isLoadingAuth: false, isLoadingPrincipal: false, displayName: 'Ann',
    appPasswords: [{ id: 'a1', description: 'Thunderbird' }], apiKeys: [], publicKeys: [],
    encryptionConfig: { type: 'Disabled' },
  } as never);
});

describe('Password & sign-in on the phone', () => {
  it('shows cards with rows: password, 2FA, connection details, app passwords, masked addresses', () => {
    render(<AccountSecuritySettings />);
    expect(screen.getByTestId('kito-sec-password')).toBeTruthy();
    expect(within(screen.getByTestId('kito-sec-totp')).getByText('totp.inactive')).toBeTruthy();
    expect(within(screen.getByTestId('kito-sec-apps')).getByText('email_client.kito_title')).toBeTruthy();
    expect(within(screen.getByTestId('kito-sec-app-passwords')).getByText('1')).toBeTruthy();
    expect(screen.getByTestId('kito-sec-masked')).toBeTruthy();
    // Masked addresses has no group label of its own: two labels on the page.
    expect(document.querySelectorAll('[data-kito-group-label]').length).toBe(2);
    // No API keys, no Encryption.
    expect(screen.queryByText('api_keys.title')).toBeNull();
    expect(screen.queryByText('sections.encryption')).toBeNull();
  });

  it('Change password is a form sheet: X, title, check mark; no button in the form', () => {
    const { baseElement } = render(<AccountSecuritySettings />);
    fireEvent.click(screen.getByTestId('kito-sec-password'));
    const head = baseElement.querySelector('[data-kito-sheet-head]') as HTMLElement;
    expect(head.querySelector('[data-kito-sheet-cancel]')).toBeTruthy();
    expect(head.querySelector('[data-kito-sheet-save]')?.hasAttribute('disabled')).toBe(true);
    const form = baseElement.querySelector('form#kito-password-form') as HTMLFormElement;
    expect(within(form).queryByRole('button', { name: 'password.submit' })).toBeNull();
    expect(form.querySelector('input[placeholder="password.current"]')).toBeTruthy();
  });

  it('Connection details: every value whole, a tap on the row copies it', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    const { baseElement } = render(<AccountSecuritySettings />);
    fireEvent.click(screen.getByTestId('kito-sec-apps'));
    const head = baseElement.querySelector('[data-kito-sheet-head]') as HTMLElement;
    expect(head.querySelector('[data-kito-sheet-back]')).toBeTruthy();
    expect(head.querySelector('[data-kito-sheet-title]')?.textContent).toBe('email_client.kito_title');
    const value = await screen.findByText('https://dav.example.com/cal/ann');
    fireEvent.click(value.closest('[data-kito-copy-row]') as HTMLElement);
    expect(writeText).toHaveBeenCalledWith('https://dav.example.com/cal/ann');
    await vi.waitFor(() => expect(value.closest('[data-kito-copy-row]')?.hasAttribute('data-copied')).toBe(true));
  });

  it('2FA opens a sub-page with the switch; switching on opens the setup sheet with the link', async () => {
    const { baseElement } = render(<AccountSecuritySettings />);
    fireEvent.click(screen.getByTestId('kito-sec-totp'));
    const sw = await screen.findByRole('switch', { name: 'totp.label' });
    fireEvent.click(sw);
    expect(await screen.findByTestId('totp-open-in-app')).toBeTruthy();
    expect((screen.getByTestId('totp-open-in-app') as HTMLAnchorElement).href).toMatch(/^otpauth:/);
    expect(screen.getByTestId('totp-setup-url')).toBeTruthy();
    const heads = baseElement.querySelectorAll('[data-kito-sheet-head]');
    expect(heads[heads.length - 1].querySelector('[data-kito-sheet-save]')).toBeTruthy();
  });

  it('App passwords: names in a card, + New opens a form sheet with the name only, the result has no X', async () => {
    const createAppPassword = vi.fn().mockResolvedValue({ id: 'a2', secret: 'abcd-efgh' });
    useAccountSecurityStore.setState({ createAppPassword } as never);
    const { baseElement } = render(<AccountSecuritySettings />);
    fireEvent.click(screen.getByTestId('kito-sec-app-passwords'));
    expect(within(await screen.findByTestId('kito-app-passwords-list')).getByText('Thunderbird')).toBeTruthy();
    fireEvent.click(screen.getByTestId('kito-app-password-new'));
    const name = await screen.findByTestId('kito-app-password-name');
    // No "More options": no expiry, no allowed addresses.
    expect(screen.queryByText('more_options')).toBeNull();
    expect(baseElement.querySelector('input[type="date"]')).toBeNull();
    fireEvent.change(name, { target: { value: 'iPhone Mail' } });
    fireEvent.submit(name.closest('form') as HTMLFormElement);
    await vi.waitFor(() => expect(createAppPassword).toHaveBeenCalledWith({ description: 'iPhone Mail', expiresAt: null, allowedIps: [] }));
    const secret = await screen.findByTestId('kito-app-password-secret');
    expect(secret.textContent).toContain('abcd-efgh');
    expect(secret.textContent).toContain('iPhone Mail');
    const heads = baseElement.querySelectorAll('[data-kito-sheet-head]');
    const head = heads[heads.length - 1];
    expect(head.querySelector('[data-kito-sheet-save]')).toBeTruthy();
    expect(head.querySelector('[data-kito-sheet-cancel]')).toBeNull();
  });

  it('App passwords: a tap on a name asks before deleting', async () => {
    const removeAppPassword = vi.fn().mockResolvedValue(undefined);
    useAccountSecurityStore.setState({ removeAppPassword } as never);
    render(<AccountSecuritySettings />);
    fireEvent.click(screen.getByTestId('kito-sec-app-passwords'));
    fireEvent.click(await screen.findByTestId('kito-app-password-a1'));
    expect(await screen.findByText('app_passwords.delete_title')).toBeTruthy();
    expect(removeAppPassword).not.toHaveBeenCalled();
  });
});
